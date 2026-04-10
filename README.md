# StudyFlow

StudyFlow es una aplicación web para organizar el estudio por **materias**, **temas** y **documentos**. Permite subir apuntes en PDF, extraer el texto automáticamente y generar material de práctica para estudiar de forma más eficiente.

## Contexto del proyecto

Este repositorio corresponde a un **proyecto de clase**, desarrollado para las **prácticas de empresa en Winecta**. El objetivo principal es aplicar buenas prácticas de desarrollo web en un caso real de apoyo al aprendizaje.

## ¿Qué problema resuelve?

En muchos entornos académicos, el material está disperso y cuesta convertir apuntes en recursos útiles para repasar. StudyFlow centraliza ese flujo en una sola herramienta:

- Organización de contenidos por materia y tema.
- Gestión de documentos PDF de estudio.
- Generación de resúmenes y preguntas tipo test para practicar.
- Seguimiento básico de respuestas y progreso de práctica.

## Funcionalidades principales

- **Gestión de materias y temas**: CRUD completo para estructurar el contenido.
- **Gestión de documentos**: alta, edición, visualización y eliminación de PDFs.
- **Extracción de texto en PDFs** para preparar contenido de estudio.
- **Generación de material con IA** (si está configurada):
  - Resumen del documento.
  - Preguntas de opción múltiple.
- **Modo práctica** para responder preguntas y revisar resultados.
- **Autenticación de usuario** para proteger el acceso a funcionalidades clave.

## Stack tecnológico

- **Backend**: PHP 8.4 + Symfony 8.
- **Base de datos**: Doctrine ORM + Doctrine Migrations.
- **Frontend**: Twig + Symfony UX/Turbo.
- **Testing**: PHPUnit.
- **Contenedores**: configuración Docker Compose incluida.

## Estructura funcional (alto nivel)

- `src/Controller`: controladores de materias, temas, documentos, seguridad y home.
- `src/Entity`: modelo de dominio (`Materia`, `Tema`, `Documento`, `Resumen`, `Pregunta`, etc.).
- `src/Service`: servicios de extracción de texto y generación de material de estudio.
- `migrations/`: historial de cambios de esquema de base de datos.

## Puesta en marcha (entorno local)

> Requisitos recomendados: PHP 8.4, Composer y una base de datos compatible con Doctrine.

1. Instalar dependencias:
   ```bash
   composer install
   ```
2. Configurar variables de entorno (`.env.local`) según tu base de datos.
3. Ejecutar migraciones:
   ```bash
   php bin/console doctrine:migrations:migrate
   ```
4. Iniciar servidor de desarrollo:
   ```bash
   symfony server:start
   ```
   o usando Docker Compose si prefieres entorno contenedorizado.

## Estado y propósito académico

Este proyecto se mantiene con un enfoque **didáctico y de aprendizaje práctico**. Aunque puede evolucionar, su finalidad principal es servir como base para practicar arquitectura web, modelado de dominio y flujos de estudio asistidos por IA dentro de un contexto formativo ligado a Winecta.
