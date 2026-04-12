# StudyFlow

> Sube tus apuntes. Obtén resúmenes y preguntas de examen. Practica hasta dominar el tema.

StudyFlow convierte documentos PDF en material de estudio activo mediante IA.
Organiza tu contenido por asignaturas y temas, genera resúmenes automáticos
y pon a prueba tu conocimiento con preguntas tipo test generadas al instante.

---

## Qué hace

| | |
|---|---|
| 📂 **Organiza** | Estructura tus apuntes por asignatura y tema |
| 🤖 **Genera** | Resúmenes y preguntas tipo test con IA a partir de tus PDFs |
| 🧠 **Practica** | Responde preguntas y revisa tu progreso por tema |
| 🔐 **Privado** | Cada usuario accede solo a su propio contenido |

---

## Demo

> _(Capturas / GIF próximamente)_

---

## Stack

- **Backend**: PHP 8.4 + Symfony 8
- **Base de datos**: MySQL / PostgreSQL vía Doctrine ORM
- **Frontend**: Twig + Symfony UX Turbo
- **IA**: integración con API externa configurable vía `.env`
- **Infra**: Docker Compose incluido

---

## Instalación

**Requisitos**: PHP 8.4, Composer, MySQL o PostgreSQL

```bash
git clone https://github.com/pepeluaybar/StudyFlow.git
cd StudyFlow
composer install
cp .env.example .env.local   # configura tu DB y API key de IA
php bin/console doctrine:migrations:migrate
symfony server:start
```

O con Docker:

```bash
docker compose up -d
```

---

## Configuración de IA

Añade tu clave en `.env.local`:

```env
AI_API_KEY=tu_clave_aqui
AI_MODEL=gpt-4o-mini   # o el modelo que uses
```

Sin esta configuración, la app funciona sin generación de material.

---

## Hoja de ruta

- [ ] Exportar resúmenes y preguntas como PDF
- [ ] Estadísticas de progreso por asignatura
- [ ] Compartir temario mediante enlace público
- [ ] Soporte multiusuario / modo equipo
