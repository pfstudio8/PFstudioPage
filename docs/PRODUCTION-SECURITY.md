# Checklist de seguridad para desplegar PFSTUDIO

## Antes de promover a main
- Revisar Actions de la revisión exacta: CI Node 22/24, auditoría npm, PostgreSQL, Chromium, CodeQL, Gitleaks y advertencias ZAP. No promover una revisión con regresiones.
- Probar staging con el mismo tipo de base de datos, proxy y configuración TLS que producción, sin copiar secretos o datos de clientes.
- Configurar NODE_ENV=production y APP_URL HTTPS. Mantener SMTP_REQUIRE_TLS=true y verificación TLS de PostgreSQL. Las conexiones PostgreSQL remotas se normalizan a verify-full; usar CA confiable si es privada.
- Confirmar que el origen no está accesible directamente desde Internet. Configurar TRUST_PROXY y TRUST_PROXY_HOPS solo tras verificar la cadena real de proxies; TRUST_CLOUDFLARE solo si el origen acepta exclusivamente tráfico del proxy de confianza. Limitar tráfico y abuso en el perímetro.
- Enrolar MFA del administrador siguiendo SECURITY-AUDIT.md, guardar copia cifrada de recuperación y confirmar acceso desde staging antes de activar el secreto en producción. No pegar semillas ni contraseñas en tickets, chats o Git.
- Verificar que la cuenta de la app de PostgreSQL no sea superusuario y que no tenga permisos sobre otras bases. Las migraciones actuales necesitan DDL sobre el esquema de PFstudio; si se separa el rol de migración del de ejecución, probar primero el procedimiento.

## Copias y recuperación
- Configurar backups cifrados automáticos en el proveedor de PostgreSQL, con retención y objetivos de recuperación acordados. Restringir el acceso a backups como a datos de clientes.
- Antes de desplegar, generar un respaldo consistente. Para SQLite activo usar el mecanismo de backup de SQLite (no copiar solamente el archivo mientras WAL está activo).
- Restaurar un backup en una instancia aislada y validar usuarios, productos, stock y pedidos. Registrar fecha de prueba, tiempo de restauración, integridad y responsable.
- Mantener secretos y semillas MFA recuperables de forma segura fuera de la base. No almacenar backups o dumps en el repositorio público.

## Si hay indicios de incidente
- Contener acceso, preservar registros sin publicar datos sensibles, revocar sesiones y rotar únicamente credenciales comprometidas con el operador autorizado.
- Revisar pedidos y modificaciones administrativas, alcance de datos y obligaciones legales aplicables.
- Verificar corrección en staging y revisar de nuevo los controles antes de volver a exponer el sitio.

Estado: guía de operación, no confirma que los controles del proveedor estén ya configurados. No se ha accedido al hosting ni a backups reales.
