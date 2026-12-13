# Changelog

Todos los cambios relevantes de **PFstudio E-commerce** se documentan en este archivo siguiendo [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [Semantic Versioning](https://semver.org/lang/es/).

## [1.0.0] - 2026-12-12

### Agregado
- **Tienda pública e-commerce** en Astro 5 + React 19 + Tailwind CSS v4: catálogo dinámico sincronizado con tablas maestras, variantes, calculadora mayorista, carrito persistente y checkout conectado al backend.
- **Autenticación y seguridad completa**:
  - Pantallas de **Iniciar sesión**, **Crear cuenta** y **Recuperar contraseña** con diseño split editorial.
  - Hashing de contraseñas con `scrypt` + salt aleatorio y cookies `HttpOnly` firmadas con HMAC.
  - Verificación de correo electrónico con código **OTP de 6 dígitos** (componente interactivo líquido con filtro SVG goo) y enlace por correo con cliente SMTP nativo + bandeja local `email_outbox`.
  - Recuperación de contraseña con revocación automática de sesiones previas.
  - Caché de sesión en `localStorage` sincronizada entre pestañas y nombre/perfil visible en la esquina superior derecha.
  - Loader tipográfico animado **P F S T U D I O** para inicio y cierre de sesión.
- **RBAC y módulos del panel administrativo (6 módulos)**:
  - Panel General, ABM de Usuarios (con baja lógica y protección estricta del único administrador activo), Perfiles y Módulos, Tablas Maestras (categorías, productos/variantes, métodos de pago y estados), Transacciones con Rollback y Mis Pedidos.
  - Validación de rutas y APIs por perfil en servidor y cliente, con redirección automática sin sesión activa.
- **Base de datos relacional (15 tablas) con soporte dual PostgreSQL / SQLite**:
  - Driver oficial `pg` compatible con **Supabase**, **Neon** o **PostgreSQL local** mediante `DATABASE_URL`, con creación automática de esquema, carga inicial y transacciones ACID (`BEGIN` / `COMMIT` / `ROLLBACK` + bloqueo `FOR UPDATE` sobre stock).
  - Respaldo automático en **SQLite** local y script de verificación `npm run db:check`.
- **Notificaciones con Sonner**: alertas apiladas de a 3 arriba a la derecha en formularios, ABM, carrito y sesión, sin `alert`/`confirm`/`prompt` nativos.
- **Calidad y CI/CD**: 27 tests automatizados (integración backend + regresión frontend) y pipeline de GitHub Actions (`.github/workflows/ci.yml`).
