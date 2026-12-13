# PFstudio — E-commerce & Panel de Gestión

Plataforma web full-stack para **PFstudio** (productos sublimados personalizados), construida con **Astro 5**, **React 19**, **Tailwind CSS v4** y backend Node.js con soporte dual para **PostgreSQL (Supabase / Neon / local)** y **SQLite**.

## Características principales

- **Tienda pública**: catálogo en vivo conectado a tablas maestras, selector de variantes, precios minoristas/mayoristas, carrito persistente y confirmación de pedidos.
- **Autenticación y seguridad**:
  - Registro, inicio de sesión, verificación de correo mediante código **OTP de 6 dígitos** y enlace temporal, y recuperación de contraseña por correo (SMTP real o modo local con `email_outbox`).
  - Hashing `scrypt`, cookies de sesión `HttpOnly` firmadas con HMAC, caché de sesión en `localStorage` y loader tipográfico **PFSTUDIO**.
- **Control de acceso por perfiles (RBAC)**:
  - ABM de usuarios con baja lógica y protección del único administrador activo.
  - ABM de perfiles y asignación dinámica de los 6 módulos (`/panel`, `/panel/usuarios`, `/panel/perfiles`, `/panel/maestros`, `/panel/transacciones`, `/panel/mis-pedidos`).
  - Protección de rutas en servidor y cliente.
- **Tablas maestras y transacciones ACID con Rollback**:
  - 15 tablas relacionales con integridad referencial.
  - Descuento atómico de stock con `ROLLBACK` automático ante errores o stock insuficiente, y reversión manual con reposición de stock y auditoría (`transaccion_logs`).
- **Notificaciones con Sonner**: alertas apiladas en la esquina superior derecha en todo el sistema, sin diálogos nativos del navegador.

## Requisitos previos

- **Node.js 22+**
- **PostgreSQL** (ej. [Supabase](https://supabase.com), [Neon](https://neon.tech) o local) — *opcional para desarrollo rápido, ya que incluye respaldo automático en SQLite*.

## Instalación y configuración

1. Cloná el repositorio e instalá dependencias:
   ```bash
   git clone https://github.com/pfstudio8/PFstudioPage.git
   cd PFstudioPage
   npm install
   ```

2. Creá tu archivo `.env` a partir de la plantilla:
   ```bash
   cp .env.example .env
   ```

3. Completá tus variables sensibles en `.env`:
   - Para **Supabase**, pegá la URI del **Session Pooler (IPv4)** en `DATABASE_URL` y dejá `DATABASE_SSL=true`.
   - Si dejás `DATABASE_URL` vacío, el proyecto usará SQLite local en `./data/pfstudio.sqlite`.

4. Verificá la conexión y creá automáticamente las 15 tablas + datos iniciales:
   ```bash
   npm run db:check
   ```

5. Iniciá el entorno de desarrollo:
   ```bash
   npm run dev
   ```

## Scripts disponibles

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Levanta el servidor de desarrollo Astro + API en `http://localhost:4321` |
| `npm run build` | Compila el sitio para producción en `dist/` |
| `npm start` | Ejecuta el servidor de producción (`server/start.mjs`) |
| `npm run check` | Ejecuta verificación de tipos TypeScript y diagnósticos de Astro |
| `npm test` | Corre la suite completa de 27 tests automatizados |
| `npm run db:check` | Prueba la conexión a PostgreSQL/SQLite y verifica las 15 tablas |

## Convenciones de Git y Versionado

- **Commits**: [Conventional Commits](https://www.conventionalcommits.org/es/) (`feat:`, `fix:`, `chore:`, `ci:`, `docs:`, `test:`, `refactor:`).
- **Versiones**: [Semantic Versioning](https://semver.org/lang/es/) (`vMAJOR.MINOR.PATCH`) documentado en [CHANGELOG.md](./CHANGELOG.md).
- **CI**: GitHub Actions (`.github/workflows/ci.yml`) ejecuta `npm run check`, `npm run build` y `npm test` automáticamente en cada `push` y `pull_request`.
