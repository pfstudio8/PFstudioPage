# Seguridad — auditoría de desarrollo

## Cambios
- Consultas SQL parametrizadas en los servicios revisados; interpolaciones de fragmentos SQL internos y placeholders generados, no de entradas de usuario.
- CSP de producción sin `unsafe-inline` en scripts; hashes de scripts inline del HTML estático generado por el build. Estilos inline siguen permitidos por compatibilidad con Astro/React.
- Operaciones de venta confirmada restringidas al administrador; clientes utilizan solicitudes WhatsApp pendientes.
- Login con error uniforme para credenciales inválidas; verificación OTP limitada por cuenta e IP. El registro y reenvío aún pueden revelar existencia de cuenta.
- Invalidación de tokens al cambiar credenciales, correo o desactivar cuentas; bloqueo por usuario para emisión/consumo de tokens y sesiones; comparación de hash al cambiar clave.
- Serialización de operaciones SQLite externas a transacciones, validación de entradas y cookies, límites de solicitudes, protección de archivos estáticos y redacción de errores.
- CI incluye npm audit con umbral alto/crítico.

## Despliegue
Configurar NODE_ENV=production, APP_URL con HTTPS y sin ruta, SESSION_SECRET aleatorio (32 bytes o más), contraseña administrativa única de 12–128 caracteres, TLS SMTP y verificación de certificado PostgreSQL. No publicar servidores de desarrollo ni permitir conexión directa al origen si se confía en cabeceras de un proxy. Los límites de memoria son por instancia: usar rate limiting compartido en el proxy para despliegue distribuido. Rotar secretos si existió exposición y revisar historial de Git con un escáner de secretos. No se cambian credenciales existentes automáticamente.

## Verificación pendiente
Ejecutar npm ci, npm run check, npm run build, npm test y npm audit. Validar CSP con el HTML real de producción en navegador (hidratación Astro, estilos, búsqueda, carrito y autenticación); probar PostgreSQL real además de SQLite. Revisar configuración del hosting, TLS, backups, permisos y secretos, ejecutar análisis SAST/DAST autorizado en staging. El análisis estático no certifica ausencia de vulnerabilidades ni sustituye una prueba de penetración. No se ejecutaron ataques contra producción.

## Fase 2 — controles reproducibles
El CI del commit 7f6d2cb informó 9 vulnerabilidades (1 crítica, 5 altas, 2 moderadas, 1 baja). El informe recomienda Astro 7.5.5. Se separó el gate npm audit de las pruebas funcionales sin reducir su severidad. El workflow de migración genera manifiestos y lockfile mediante npm, ejecuta instalación limpia, typecheck, build, pruebas y auditoría; no publica cambios automáticamente. Solo incorporar ambos manifiestos al verificar los resultados. Security verification incorpora CodeQL, Gitleaks, PostgreSQL en una BD de CI y ZAP baseline pasivo en un servidor local con datos ficticios. Estos controles están configurados, no equivalen a resultados aprobados. No compartir logs que contengan credenciales reales. Los controles de infraestructura, MFA y limitación distribuida requieren configuración y pruebas adicionales. No se ejecuta DAST contra producción.
