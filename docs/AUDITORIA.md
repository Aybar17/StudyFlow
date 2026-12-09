# Auditoría técnica de StudyFlow

**Fecha:** 9/12/2026 · **Versión auditada:** `ccf2bc9` (rama `main`) · **Rama con los cambios:** `mejora/auditoria-2026-12-09`

## 1. Alcance y método

StudyFlow tiene dos aplicaciones en el mismo repositorio:

| Parte | Estado | Líneas | Revisión |
|---|---|---|---|
| `web/`: app estática publicada en GitHub Pages | En producción | ~2.900 de JS propio | Lectura completa, refactorización, 216 pruebas, prueba manual en Chromium |
| `src/`, `templates/`: versión Symfony | «En desarrollo» según el README | ~4.250 de PHP y Twig | Lectura de controladores, formularios, servicios y `security.yaml`. **No se ha ejecutado**: no hay PHP en el equipo donde se auditó. |

Para cada hallazgo se indica la severidad (**Alta**: explotable o con pérdida de datos; **Media**: fallo funcional o riesgo con condiciones; **Baja**: deuda o mejora), dónde está y si queda corregido en la rama.

## 2. Resumen

- **Seguridad (web):** había una **XSS persistente** al importar copias `.json`. Es explotable justo en el caso de uso que la app recomienda («compartir tus apuntes preparados con compañeros») y permite leer la clave de Gemini guardada en el navegador. **Corregida** con validación estricta del esquema y escape de todos los atributos.
- **Seguridad (Symfony):** no hay control de propiedad. Cualquier usuario autenticado lista, ve, edita y borra los documentos, asignaturas y temas de los demás, y los PDF quedan en `public/uploads`. **Pendiente**: el aviso queda en el README.
- **Arquitectura:** `app.js` tenía 974 líneas con rutas, vistas, reglas, E/S y eventos mezclados, sin ninguna prueba. Queda dividido en 6 módulos con responsabilidades separadas; las vistas y las reglas son funciones puras con pruebas.
- **Fallos funcionales corregidos:** 6, entre ellos dos destapados al escribir las pruebas (listas `[1,2,3]` mal comparadas y comillas perdidas al reparar diagramas).
- **Calidad:** de 20 pruebas con `node --test` a **216 con Vitest** (unitarias, de vistas con jsdom e integración de la app completa), ESLint sin avisos y una CI con lint, pruebas en Node 22 y 24, sintaxis PHP y despliegue condicionado.

## 3. Arquitectura

### Antes

```
index.html ─▶ app.js (974 líneas: estado global + router + 7 vistas + 40 acciones + IndexedDB + IA + PDF)
                ├─ core.js, notes.js, bank.js, demo.js   (generación sin IA, bien aislada)
                ├─ ai.js, tasks.js                       (IA, bien aislada)
                ├─ storage.js                            (IndexedDB + migración + importación)
                ├─ markdown.js, mathcheck.js, runners/   (bien aislados)
                └─ ollama.js                             (código muerto: nadie lo importa)
```

Puntos fuertes que se conservan: sin compilación, dependencias del navegador incluidas en el repositorio, generación sin IA de buena calidad (`core.js`), IA con reintentos y modelo alternativo, Python en un Web Worker con tiempo límite, DOMPurify en todo el Markdown.

### Después

| Módulo | Líneas | Responsabilidad | ¿Toca el DOM? |
|---|---|---|---|
| `app.js` | 714 | Controlador: eventos, diálogos, IndexedDB, IA, PDF | Sí (el único) |
| `views.js` | 499 | Pantallas como funciones `estado → HTML` | No |
| `model.js` | 186 | Reglas: crear, sesiones, fallos, repaso, mezcla | No |
| `schema.js` | 182 | Formato v3, migración, validación de copias | No |
| `router.js` | 27 | Rutas `#/…` | No |
| `search.js` | 49 | Búsqueda y resaltado | No |
| `html.js` | 33 | Escape y formatos | No |

`app.js` sigue siendo el módulo más largo porque concentra las 40 acciones, pero ya no contiene reglas ni plantillas. Cada acción es una entrada de un mapa `actions` en lugar de un `switch` de 200 líneas.

## 4. Hallazgos

### 4.1 Seguridad

| # | Severidad | Hallazgo | Dónde | Estado |
|---|---|---|---|---|
| S1 | **Alta** | **XSS persistente por copia importada.** `validateImport` solo comprobaba que hubiera `materias[].nombre` y `temas[]`. Los `id`, `paginas`, `analisis.mezcla` y otros campos se insertaban sin escapar en atributos (`href="#/m/${m.id}"`, `style="flex:${v}"`, `${d.paginas} págs.`). Una copia con `"id": "\"><img src=x onerror=…>"` ejecuta JavaScript al abrir la lista, y ese código puede leer `geminiClave` en IndexedDB y enviarla fuera. | `storage.js`, `app.js` | **Corregido.** `schema.js` normaliza campo a campo (ids con `^[\w-]{1,100}$`, números finitos, fechas ISO, tipos conocidos, mezcla numérica, URL de Ollama `http(s)`), también al cargar desde IndexedDB. Las vistas escapan todos los atributos. Lo prueban `schema.test.js`, `views.test.js` y la importación maliciosa de `app.integration.test.js`. |
| S2 | **Alta** (Symfony) | **Sin control de propiedad (IDOR).** `index()` lista los documentos de todos los usuarios; `show`, `edit`, `delete`, `generar-ia` y `practicar` solo comprueban que haya sesión. `Materia` y `Tema` son globales. | `DocumentoController`, `MateriaController`, `TemaController` | Pendiente. Propuesta: `DocumentoVoter` con `#[IsGranted('DOC_EDIT', 'documento')]`, `findBy(['usuario' => $this->getUser()])` y relación `usuario` en `Materia`. |
| S3 | Media (Symfony) | **PDF en `public/uploads`**: se sirven sin autenticación a quien conozca la URL (el sufijo aleatorio de 12 hex dificulta adivinarla, pero la URL se filtra en historiales y en el HTML). | `services.yaml`, `storeUploadedPdf` | Pendiente: guardar fuera de `public/` y servir con `BinaryFileResponse` tras comprobar la propiedad. |
| S4 | Media | **Dependencias de CDN sin integridad**: Mermaid (jsDelivr) y webR (`webr.r-wasm.org`) se importan en tiempo de ejecución. Un CDN comprometido ejecutaría código con acceso a la clave. | `markdown.js`, `runners/r.js` | Pendiente (hoja de ruta): incluirlos en `web/vendor`. Los `import()` dinámicos no admiten SRI. |
| S5 | Media | **Sin Content-Security-Policy.** GitHub Pages no permite cabeceras, pero sí `<meta http-equiv="Content-Security-Policy">`. Habría limitado S1. | `index.html` | Pendiente: requiere probar Pyodide (`wasm-unsafe-eval`), webR (workers y `blob:`) y Ollama en `localhost`. |
| S6 | Baja | La clave de Gemini se guarda en claro en IndexedDB. Es inherente a una app sin servidor; con S1 corregido, el riesgo residual es otra extensión o script con acceso al origen. | `storage.js` | Aceptado y documentado. Mejora posible: cifrado con contraseña local (WebCrypto). |
| S7 | Baja | Prompt injection: el texto de los PDF va dentro del prompt. El daño queda acotado porque toda salida de la IA pasa por `sanitizeActivities` y DOMPurify, y el código generado (`comprobacion`) se evalúa en el worker de Pyodide, no en la página. | `tasks.js` | Aceptado. |
| S8 | Baja | `.env`, `.env.dev` y `.env.test` están versionados. Es la convención de Symfony (los secretos van en `.env.local`, ignorado), pero conviene confirmar que `APP_SECRET` no es un valor real. **No se ha comprobado**: el contenido no se revisó durante la auditoría. | raíz | Revisar a mano. |

### 4.2 Fallos funcionales

| # | Severidad | Hallazgo | Estado |
|---|---|---|---|
| F1 | Media | **Resaltado de la búsqueda roto con entidades HTML.** La expresión regular se aplicaba sobre el texto ya escapado: buscar «amp», «lt» o «quot» partía `&amp;` y mostraba basura. Además no plegaba tildes al resaltar, aunque sí al buscar. | Corregido (`search.js`, `highlight`) |
| F2 | Media | **Listas sin espacios mal comparadas.** En `compare.js`, la salida esperada `[1,2,3]` se leía como los números `1.2` y `3` (la coma se tomaba como decimal). Un ejercicio generado por la IA con ese formato no se podía aprobar. Lo destapó una prueba nueva. | Corregido (detección de contexto de lista) |
| F3 | Baja | **`repairMermaid` perdía comillas**: `A((Inicio "x"))` acababa como `"Inicio 'x"` porque se quitaban todas las comillas finales, no solo las que envolvían la etiqueta. Lo destapó una prueba nueva. | Corregido |
| F4 | Baja | **Barajado sesgado**: `sort(() => Math.random() - 0.5)` no da permutaciones equiprobables (depende del algoritmo de ordenación del motor). | Corregido: Fisher–Yates con azar inyectable, con prueba de uniformidad |
| F5 | Baja | **Descarga de la copia**: `revokeObjectURL` justo después de `click()` puede cancelar la descarga en algunos navegadores. | Corregido: se revoca a los 60 s |
| F6 | Baja | **Varias soluciones con «x =»**: `checkMath('2; -2', 'x = -2 o x = 2')` solo funcionaba por casualidad (math.js evaluaba la asignación). | Corregido: cada solución se normaliza por separado |
| F7 | Baja | Importar una copia sustituía los datos actuales sin avisar. | Corregido: confirmación con el número de asignaturas |
| F8 | Baja | Si IndexedDB no está disponible (modo privado), se trabajaba en memoria sin decirlo. | Corregido: aviso único |

### 4.3 Deuda técnica

| # | Hallazgo | Estado |
|---|---|---|
| D1 | `app.js` monolítico y sin pruebas (ver §3). | Corregido |
| D2 | `ollama.js` era código muerto (duplicaba `ai.js`). | Eliminado |
| D3 | Importaciones sin uso (`keyTerms`, `summarize`) y `DEMOS` importado dos veces. | Corregido; ESLint lo vigila |
| D4 | Los fallos se identifican por los primeros 140 caracteres del enunciado: dos actividades con el mismo inicio colisionan, y regenerar actividades «pierde» los fallos. | Centralizado en `model.failureKey` (mismo formato, compatible con los datos guardados). Pendiente migrar a ids. |
| D5 | Validación de actividades duplicada entre la IA y la carga de datos. | Unificada en `sanitizeActivities(…, { keepIds })` |
| D6 | Pruebas con `node --test` solo de 3 módulos; CI solo en cambios de `web/`. | Vitest, 12 archivos y CI en cada push y PR |
| D7 | Symfony sin pruebas (`tests/` solo tiene `bootstrap.php`). | La CI comprueba la sintaxis PHP; faltan pruebas funcionales |

### 4.4 Rendimiento

| Aspecto | Observación | Recomendación |
|---|---|---|
| Pintado | Cada respuesta vuelve a pintar la pantalla entera con `innerHTML`. Con sesiones de 15 actividades no se nota, pero reinicia el scroll de los editores y vuelve a pasar `enhance()` por todo el Markdown. | Pintado incremental de la tarjeta de la actividad actual. |
| PDF | `pdf.js` se carga solo al subir el primer PDF y la extracción va página a página. | Correcto. |
| Pyodide | ~10 MB que se descargan la primera vez (con tiempo de espera de 120 s); el worker se reutiliza y se recrea si se cuelga. | Precalentar al entrar en una asignatura de Python (`warmUpPython` existe pero no se usa). |
| IA | Con Gemini y texto pobre se envían los PDF en base64 (hasta 15 MB en total), y la conversión a base64 va por bloques de 32 KB. | Correcto. |
| Búsqueda | Se dividen en frases todos los documentos en cada búsqueda: O(texto total). Con decenas de PDF sigue siendo instantánea. | Índice invertido si se llega a cientos de documentos. |

### 4.5 Escalabilidad

StudyFlow web es local por diseño: escala con cada navegador y no hay servidor que saturar. Los límites reales son:

- **Cuota de IndexedDB** (normalmente un porcentaje del disco). Los PDF son lo que más ocupa; convendría mostrar `navigator.storage.estimate()` en Ajustes y pedir `navigator.storage.persist()` para que el navegador no borre los datos.
- **Límites del plan gratuito de Gemini** (peticiones por minuto): ya se gestionan con espera y reintento ante el error 429.
- **Tamaño del estado**: se guarda entero en cada cambio (`put` de un único objeto). Con muchas asignaturas conviene un almacén por asignatura.

La versión Symfony, si se retoma, necesita resolver S2 y S3 antes de pensar en escalar: la generación con IA debería ir a una cola (Symfony Messenger ya está instalado) en lugar de ejecutarse dentro de la petición.

## 5. Cómo se ha comprobado

| Comprobación | Resultado |
|---|---|
| `npm run lint` (ESLint 9, reglas recomendadas y `eqeqeq`, `prefer-const`, `no-var`) | 0 errores, 0 avisos |
| `npm test` (Vitest 3, Node 24) | 216 pruebas en verde, 12 archivos |
| Cobertura | 78 % de líneas en total; ~100 % en `core`, `model`, `schema`, `search`, `router`, `ai`, `notes`, `views` |
| Prueba manual en Chromium (navegador integrado de la app de Claude, servidor estático local) | Demo, navegación, sesión de práctica, ejercicio de Python ejecutado con Pyodide (3/3 pruebas), búsqueda y recarga con los datos conservados. Sin errores en consola. |
| `ci.yml` | YAML válido; el paso de resumen de cobertura se ha ejecutado en local. **La CI no se ha ejecutado en GitHub**: la rama no está subida. |

**Sin comprobar:** el job de PHP de la CI (no hay PHP en este equipo), R con webR, Gemini y Ollama reales (solo con `fetch` simulado), Firefox y Safari.

## 6. Siguientes pasos, por prioridad

1. Subir la rama, abrir un PR y ver la CI en verde (en especial el job de PHP).
2. S2 y S3 en Symfony, o retirar la versión servidor del repositorio si no se va a continuar.
3. S4 y S5: incluir Mermaid y webR en `web/vendor` y añadir la CSP.
4. D4: migrar los fallos a ids de actividad.
5. Pruebas de extremo a extremo con Playwright (Pyodide real, Firefox).
