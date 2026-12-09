# StudyFlow

[![CI](https://github.com/Aybar17/StudyFlow/actions/workflows/ci.yml/badge.svg)](https://github.com/Aybar17/StudyFlow/actions/workflows/ci.yml)

**Repaso para exámenes a partir de tus PDF.** Sube los apuntes de cada tema y StudyFlow prepara el repaso que encaja con la asignatura: test y preguntas cortas en teoría, código que se ejecuta y se corrige en programación, y ejercicios con resultado o foto en matemáticas.

**[Abrir StudyFlow](https://aybar17.github.io/StudyFlow/)** · funciona en el navegador, sin cuenta ni instalación

![Ejercicio de Python corregido con pruebas automáticas](docs/captura-codigo.png)

## Qué hace

| | |
|---|---|
| **Gestiona tus PDF** | Guarda los PDF por asignatura y tema, los abre dentro de la app y busca en todos tus apuntes a la vez, sin distinguir tildes ni mayúsculas. |
| **Elige cómo preguntarte** | Detecta si la asignatura es de teoría, programación (Python o R) o matemáticas. Con IA hace un análisis más fino y propone qué mezcla de actividades conviene. Puedes darle tus propias preferencias. |
| **Apuntes prácticos** | Índice navegable, secciones, ejemplos, tablas, fórmulas (KaTeX), diagramas (Mermaid), errores frecuentes y una lista de repaso de última hora. |
| **Flashcards** | Se generan al momento y aparecen mientras la IA prepara el resto, para que no pierdas el tiempo esperando. |
| **Código que se ejecuta** | Python (Pyodide) y R (webR) corren en el navegador. Las pruebas comprueban valores, no textos exactos: vale cualquier solución correcta. Pistas graduales y comentario de la IA. |
| **Ejercicios de matemáticas** | Escribe el resultado y se compara por equivalencia (1/2 = 0,5; 2(x+1) = 2x+2; matrices; varias soluciones en cualquier orden). Con IA puedes subir una foto de tu resolución. |
| **Corrección abierta** | Las respuestas cortas se corrigen por ideas, no por palabras exactas. Sin IA, la corrección es aproximada y tú decides si la sabías. |
| **Repaso de última hora** | Mezcla actividades de todos los temas de una asignatura empezando por las que fallaste. |

![Ejercicio de matemáticas con resultado equivalente](docs/captura-ejercicio.png)

## IA: tu propia clave, gratis

StudyFlow no tiene servidor. Para la IA, cada persona usa la suya:

- **Gemini (recomendado).** Crea una clave gratuita en [Google AI Studio](https://aistudio.google.com/apikey) y pégala en **Ajustes**. No hace falta tarjeta. La clave se guarda solo en tu navegador, viaja en una cabecera HTTP (nunca en la URL) y no se incluye en las copias que descargas. En el plan gratuito, Google puede usar lo que envías para mejorar sus productos: no subas documentos con datos personales.
- **Ollama.** Modelo en tu ordenador, totalmente privado. Arráncalo con `OLLAMA_ORIGINS=https://aybar17.github.io ollama serve`.
- **Sin IA.** Resumen, conceptos clave, flashcards, test, preguntas cortas y un banco de ejercicios de Python, R y matemáticas incluidos.

Si Gemini está saturado (errores 5xx), StudyFlow reintenta con espera creciente, prueba otros modelos Flash de tu cuenta y, si todo falla, te deja la versión generada en el navegador.

![Asignatura con el tipo detectado y tus preferencias](docs/captura-asignatura.png)

## Privacidad y seguridad

- Asignaturas, PDF y resultados se guardan en IndexedDB, dentro de tu navegador. Lo único que sale es lo que envías a tu propio proveedor de IA.
- Las copias `.json` que importas pasan por una validación estricta (`web/js/schema.js`): identificadores, números, fechas y tipos se comprueban uno a uno y lo que no encaja se corrige o se descarta. Una copia manipulada no puede inyectar HTML ni JavaScript, y nunca se importan los ajustes ni la clave de otra persona.
- Todo lo que viene de la IA se valida antes de usarse (`sanitizeActivities`) y el Markdown se limpia con DOMPurify antes de mostrarse.
- El código de los ejercicios se ejecuta aislado de la página: Python en un Web Worker con Pyodide (un bucle infinito se corta a los 8 s y el worker se recrea) y R en webR.

## Arquitectura

La app es HTML, CSS y JavaScript con módulos ES, sin paso de compilación: lo que hay en `web/` es exactamente lo que se publica.

```mermaid
flowchart LR
  UI["index.html<br/>eventos del DOM"] --> APP["app.js<br/>controlador"]
  APP --> ROUTER["router.js<br/>rutas #/…"]
  APP --> VIEWS["views.js<br/>pantallas como funciones puras"]
  APP --> MODEL["model.js<br/>reglas: sesiones, fallos, repaso"]
  APP --> STORAGE["storage.js<br/>IndexedDB"]
  STORAGE --> SCHEMA["schema.js<br/>validación y migraciones"]
  APP --> TASKS["tasks.js<br/>prompts y validación"]
  TASKS --> AI["ai.js<br/>Gemini · Ollama"]
  MODEL --> CORE["core.js<br/>NLP sin IA"]
  VIEWS --> MD["markdown.js<br/>marked + KaTeX + DOMPurify"]
  APP --> RUN["runners/<br/>Pyodide · webR"]
  APP --> MATH["mathcheck.js<br/>math.js"]
```

| Capa | Archivos | Responsabilidad |
|---|---|---|
| Controlador | `js/app.js` | Escucha eventos, llama a las reglas y a los servicios y vuelve a pintar. Es el único módulo con efectos sobre el DOM. |
| Vistas | `js/views.js`, `js/html.js` | Funciones `estado → HTML`. Todo texto del usuario pasa por `esc()`; el Markdown, por DOMPurify. |
| Dominio | `js/model.js`, `js/search.js`, `js/router.js` | Crear asignaturas y temas, sesiones de práctica, registro de fallos, repaso, búsqueda y rutas. Sin DOM: se prueban en Node. |
| Datos | `js/schema.js`, `js/storage.js` | Formato del estado (versión 3), migración desde versiones anteriores, importación y exportación, IndexedDB con respaldo en memoria. |
| Generación sin IA | `js/core.js`, `js/notes.js`, `js/bank.js`, `js/demo.js` | Frases, conceptos clave, resumen extractivo, preguntas tipo test, flashcards y banco de ejercicios. |
| IA | `js/ai.js`, `js/tasks.js` | Proveedores (Gemini con reintentos y modelos alternativos, Ollama) y tareas: analizar la asignatura, apuntes, actividades y corrección. |
| Corrección | `js/runners/`, `js/mathcheck.js` | Ejecución de Python y R con entradas simuladas, comparación flexible de la salida y equivalencia matemática. |

### Estructura del repositorio

```
web/                    Aplicación publicada en GitHub Pages
  index.html
  styles.css
  js/                   Módulos (ver la tabla de arriba)
  tests/                Vitest: unitarias, de vistas (jsdom) e integración
  vendor/               Dependencias del navegador incluidas en el repositorio
.github/workflows/ci.yml  Lint, pruebas, sintaxis PHP y despliegue
docs/                   Capturas y auditoría técnica
src/, templates/, …     Primera versión con Symfony (en desarrollo, ver abajo)
```

## Instalación y desarrollo

Requisitos: Node.js 22 o superior (solo para lint y pruebas) y Python 3 (o cualquier servidor estático).

```bash
git clone https://github.com/Aybar17/StudyFlow.git
cd StudyFlow
npm ci                 # ESLint, Vitest y jsdom
npm run serve          # http://localhost:8000
```

La app necesita servirse por HTTP (los módulos ES y los Web Workers no funcionan con `file://`).

| Comando | Qué hace |
|---|---|
| `npm run serve` | Sirve `web/` en el puerto 8000. |
| `npm run lint` | ESLint sobre `web/js` y `web/tests`. |
| `npm test` | Todas las pruebas una vez. |
| `npm run test:watch` | Pruebas en modo vigilancia mientras programas. |
| `npm run coverage` | Pruebas con informe de cobertura en `coverage/`. |
| `npm run check` | Lint y pruebas, lo mismo que comprueba la CI. |

### Pruebas

| Archivo | Tipo | Qué cubre |
|---|---|---|
| `core.test.js` | Unitarias | Normalización, frases, conceptos clave, resumen, preguntas, flashcards, corrección local, tipo de asignatura. |
| `schema.test.js` | Unitarias | Migración de la versión 1, copias maliciosas, números y fechas imposibles, ids repetidos, exportación de ida y vuelta. |
| `model.test.js` | Unitarias | Sesiones, fallos, repaso, mezcla de actividades, barajado uniforme (Fisher–Yates). |
| `activities.test.js`, `mathcheck.test.js` | Unitarias | Comparación de salidas de programas, validación de actividades y equivalencia matemática. |
| `search.test.js`, `router.test.js`, `markdown.test.js` | Unitarias | Búsqueda y resaltado, rutas, Markdown seguro con fórmulas y reparación de diagramas. |
| `ai.test.js`, `tasks.test.js` | Integración (fetch simulado) | Gemini y Ollama: cabeceras, reintentos ante 503 y 429, modelos alternativos, errores y validación de lo que responde la IA. |
| `views.test.js` | Vistas (jsdom) | Cada pantalla y que ningún dato del usuario se cuele sin escapar. |
| `app.integration.test.js` | Integración (jsdom) | La app completa: demo, navegación, una sesión de práctica, búsqueda e importación de una copia maliciosa. |

Ninguna prueba sale a la red.

### Ejemplos de uso

**Repasar sin IA en un minuto**

1. Abre la app y pulsa **Probar con ejemplos**.
2. Entra en *Introducción a la Programación* → *Tema 4* → **Practicar** → **Empezar**.
3. En un ejercicio de código escribe tu solución y pulsa **Comprobar**: se ejecuta en tu navegador contra las pruebas del ejercicio.

**Tus apuntes con Gemini**

1. **Ajustes** → Gemini → pega tu clave → **Conectar y probar**.
2. Crea la asignatura, un tema y sube los PDF (o pega el texto).
3. **Preparar apuntes y práctica**: mientras la IA trabaja, repasas con flashcards.

**Pasar tus datos a otro dispositivo**

**Ajustes** → **Descargar copia** genera `studyflow-AAAA-MM-DD.json` (sin PDF ni clave). En el otro navegador, **Importar copia** (sustituye los datos actuales, con confirmación).

**Usar las funciones de núcleo desde Node**

```js
import { summarize, makeQuestions } from './web/js/core.js';

const apuntes = 'La media aritmética resume los datos en un solo número. …';
console.log(summarize(apuntes, 3));
console.log(makeQuestions(apuntes, { count: 5, seed: 'repaso' }));
```

## Integración continua

`.github/workflows/ci.yml` se ejecuta en cada push a `main` y en cada pull request:

1. **ESLint** sobre el código y las pruebas.
2. **Vitest** en Node 22 y 24, con resumen de cobertura en la página de la ejecución.
3. **Symfony**: `composer validate` y `php -l` sobre todos los archivos PHP.
4. **Despliegue en GitHub Pages**, solo desde `main` y solo si el lint y las pruebas pasan.

## Versión servidor (Symfony)

La primera versión de StudyFlow es una aplicación Symfony con usuarios, base de datos y generación con OpenAI u Ollama. **Está en desarrollo y no debe exponerse a Internet todavía**: la auditoría ([docs/AUDITORIA.md](docs/AUDITORIA.md)) detalla los problemas de control de acceso pendientes.

**Requisitos:** PHP 8.4, Composer, MySQL o PostgreSQL y `pdftotext`.

```bash
composer install
cp .env.example .env.local   # configura la base de datos y la IA
php bin/console doctrine:migrations:migrate
symfony server:start
```

Stack: PHP 8.4, Symfony 8, Doctrine ORM, Twig y Symfony UX Turbo.

## Hoja de ruta

**Corto plazo**
- [ ] Política de seguridad de contenidos (CSP) con `<meta http-equiv>` y lista blanca de orígenes (Gemini, Ollama local, CDN de webR y Mermaid).
- [ ] Incluir Mermaid y webR en `web/vendor` para no depender de CDN de terceros y poder funcionar sin conexión.
- [ ] Identificar los fallos por el id de la actividad en lugar de por el enunciado (con migración del formato actual).
- [ ] Service Worker para instalar StudyFlow como PWA y usarla sin conexión.

**Medio plazo**
- [ ] Repetición espaciada (SM-2 o FSRS) para decidir qué repasar cada día.
- [ ] Pruebas de extremo a extremo con Playwright en Chromium y Firefox, incluida la ejecución real de Pyodide.
- [ ] Pintado incremental de la sesión de práctica en lugar de volver a pintar la pantalla entera en cada respuesta.
- [ ] Cifrado opcional de la clave de Gemini con una contraseña local (WebCrypto).

**Versión servidor**
- [ ] Propiedad de asignaturas, temas y documentos por usuario con un *Voter* de Symfony y filtrado en los repositorios.
- [ ] PDF fuera de `public/`, servidos por un controlador que compruebe el acceso.
- [ ] Pruebas funcionales con PHPUnit y base de datos SQLite en memoria.
- [ ] Decidir si la versión servidor se mantiene o se retira en favor de la web local.

## Licencias de terceros

Incluidas en `web/vendor`: [pdf.js](https://github.com/mozilla/pdf.js) (Apache 2.0), [Pyodide](https://pyodide.org) (MPL 2.0), [marked](https://marked.js.org) (MIT), [DOMPurify](https://github.com/cure53/DOMPurify) (Apache 2.0 / MPL 2.0), [KaTeX](https://katex.org) (MIT) y [math.js](https://mathjs.org) (Apache 2.0). Se cargan desde su CDN oficial cuando hacen falta: [webR](https://docs.r-wasm.org/webr/latest/) (MIT) y [Mermaid](https://mermaid.js.org) (MIT).
