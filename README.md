# StudyFlow

**Sube tus apuntes, saca un resumen y ponte a prueba con un test.**

StudyFlow organiza tus apuntes por asignatura y tema, extrae las ideas principales y genera preguntas tipo test para practicar hasta dominar cada tema.

**[Probar StudyFlow en el navegador](https://aybar17.github.io/StudyFlow/)** · no necesita cuenta ni instalación

![StudyFlow: tema con resumen, conceptos clave y práctica](docs/captura-tema.png)

## Qué hace

| | |
|---|---|
| **Organiza** | Asignaturas, temas y documentos en un solo sitio. |
| **Lee tus PDF** | Extrae el texto de los PDF en tu propio navegador. También puedes pegar texto. |
| **Resume** | Elige las frases que concentran los conceptos clave del tema y las deja en su orden. |
| **Pregunta** | Genera preguntas tipo test ocultando un concepto clave de tus apuntes, con opciones que concuerdan en género y número. |
| **Practica** | Corrige al momento, enseña la frase de tus apuntes donde está la respuesta y te deja repetir solo los fallos. |
| **Guarda tu progreso** | Historial de resultados por tema. Todo se guarda en tu navegador y puedes descargar una copia. |

![Pregunta de práctica con la corrección](docs/captura-pregunta.png)

## Privacidad

Tus apuntes no salen de tu dispositivo: la web no tiene servidor y guarda los datos en IndexedDB, dentro de tu navegador.

## IA local opcional

Sin configurar nada, el resumen y las preguntas se generan con un algoritmo propio que funciona en el navegador. Si tienes [Ollama](https://ollama.com) instalado, puedes usar un modelo local desde **Ajustes** para obtener un material más elaborado. Para que la web pueda hablar con Ollama, arráncalo permitiendo su origen:

```bash
OLLAMA_ORIGINS=https://aybar17.github.io ollama serve
```

## Estructura del repositorio

```
web/        Versión web (HTML, CSS y JavaScript sin dependencias de compilación)
  js/core.js     Frases, conceptos clave, resumen y preguntas
  js/app.js      Interfaz
  tests/         Pruebas de la lógica (node --test)
src/, templates/ Versión servidor con Symfony (en desarrollo)
```

### Probar la web en local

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

## Licencias

La lectura de PDF usa [pdf.js](https://github.com/mozilla/pdf.js) (Apache 2.0), incluido en `web/vendor/pdfjs`.
