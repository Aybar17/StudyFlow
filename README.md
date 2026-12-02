# StudyFlow

**Repaso para exámenes a partir de tus PDF.** Sube los apuntes de cada tema y StudyFlow prepara el repaso que encaja con la asignatura: test y preguntas cortas en teoría, código que se ejecuta y se corrige en programación, y ejercicios con resultado o foto en matemáticas.

**[Abrir StudyFlow](https://aybar17.github.io/StudyFlow/)** · funciona en el navegador, sin cuenta ni instalación

![Ejercicio de Python corregido con pruebas automáticas](docs/captura-codigo.png)

## Qué hace

| | |
|---|---|
| **Gestiona tus PDF** | Guarda los PDF por asignatura y tema, los abre dentro de la app y busca en todos tus apuntes a la vez. |
| **Elige cómo preguntarte** | Detecta si la asignatura es de teoría, programación (Python o R) o matemáticas. Con IA hace un análisis más fino y te dice qué mezcla de actividades conviene. Puedes darle tus propias preferencias. |
| **Apuntes prácticos** | Índice navegable, secciones, ejemplos, tablas, fórmulas (KaTeX), diagramas (Mermaid), errores frecuentes y una lista de repaso de última hora. |
| **Flashcards** | Se generan al momento y aparecen mientras la IA prepara el resto, para que no pierdas el tiempo esperando. |
| **Código que se ejecuta** | Python (Pyodide) y R (webR) corren en el navegador. Las pruebas comprueban valores, no textos exactos: vale cualquier solución correcta. Pistas graduales y comentario de la IA. |
| **Ejercicios de matemáticas** | Escribe el resultado y se compara por equivalencia (1/2 = 0,5, 2(x+1) = 2x+2, matrices, varias soluciones). Con IA puedes subir una foto de tu resolución. |
| **Corrección abierta** | Las respuestas cortas se corrigen por ideas, no por palabras exactas. Sin IA, la corrección es aproximada y tú decides si la sabías. |
| **Repaso de última hora** | Mezcla actividades de todos los temas de una asignatura empezando por las que fallaste. |

![Ejercicio de matemáticas con resultado equivalente](docs/captura-ejercicio.png)

## IA: tu propia clave, gratis

StudyFlow no tiene servidor. Para la IA, cada persona usa la suya:

- **Gemini (recomendado).** Crea una clave gratuita en [Google AI Studio](https://aistudio.google.com/apikey) y pégala en **Ajustes**. No hace falta tarjeta. La clave se guarda solo en tu navegador y no se incluye en las copias que descargas. En el plan gratuito, Google puede usar lo que envías para mejorar sus productos: no subas documentos con datos personales.
- **Ollama.** Modelo en tu ordenador, totalmente privado. Arráncalo con `OLLAMA_ORIGINS=https://aybar17.github.io ollama serve`.
- **Sin IA.** Resumen, conceptos clave, flashcards, test, preguntas cortas y un banco de ejercicios de Python, R y matemáticas incluidos.

![Asignatura con el tipo detectado y tus preferencias](docs/captura-asignatura.png)

## Privacidad

Asignaturas, PDF y resultados se guardan en IndexedDB, dentro de tu navegador. Lo único que sale es lo que envías a tu propio proveedor de IA.

## Estructura

```
web/                 Aplicación (HTML, CSS y JavaScript, sin compilación)
  js/core.js         Frases, conceptos clave, resumen, flashcards y preguntas sin IA
  js/ai.js           Proveedores de IA (Gemini y Ollama)
  js/tasks.js        Análisis de la asignatura, apuntes, actividades y corrección
  js/runners/        Ejecución y corrección de Python y R
  js/mathcheck.js    Comparación de resultados matemáticos
  js/bank.js         Ejercicios incluidos
  tests/             Pruebas (node --test)
src/, templates/     Primera versión con Symfony (en desarrollo)
```

### Probar en local

```bash
cd web
python -m http.server 8000      # abre http://localhost:8000
node --test tests/*.test.mjs    # pruebas
```

## Versión servidor (Symfony)

La primera versión de StudyFlow es una aplicación Symfony con usuarios, base de datos y generación con OpenAI u Ollama. Sigue en desarrollo.

**Requisitos:** PHP 8.4, Composer, MySQL o PostgreSQL y `pdftotext`.

```bash
git clone https://github.com/Aybar17/StudyFlow.git
cd StudyFlow
composer install
cp .env.example .env.local   # configura la base de datos y la IA
php bin/console doctrine:migrations:migrate
symfony server:start
```

Stack: PHP 8.4, Symfony 8, Doctrine ORM, Twig y Symfony UX Turbo.

## Licencias de terceros

Incluidas en `web/vendor`: [pdf.js](https://github.com/mozilla/pdf.js) (Apache 2.0), [Pyodide](https://pyodide.org) (MPL 2.0), [marked](https://marked.js.org) (MIT), [DOMPurify](https://github.com/cure53/DOMPurify) (Apache 2.0 / MPL 2.0), [KaTeX](https://katex.org) (MIT) y [math.js](https://mathjs.org) (Apache 2.0). Se cargan desde su CDN oficial cuando hacen falta: [webR](https://docs.r-wasm.org/webr/latest/) y [Mermaid](https://mermaid.js.org) (MIT).
