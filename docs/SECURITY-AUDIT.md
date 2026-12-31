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

## Resultados de las primeras ejecuciones
- PostgreSQL real: 1 prueba de integración aprobada (autorización, inyección SQL, OTP concurrente, idempotencia y stock).
- CodeQL ejecutado y SARIF publicado; revisar alertas individuales.
- ZAP baseline: 62 reglas PASS, 6 WARN, 0 FAIL. Se corrigieron formularios de credenciales con method POST y se agregó no-store a HTML de autenticación. Los assets públicos son cacheables intencionalmente; revisar URLs de catálogo, CSP de imágenes externas y COEP antes de cambiar políticas que puedan romper recursos. ZAP baseline no reemplaza pruebas activas autenticadas.
- Gitleaks: el análisis de 35 commits encontró 2 posibles secretos históricos. No se borró ni reescribió Git; se debe identificar el tipo de credencial, revocarla/rotarla en su proveedor y verificar si hubo uso indebido. El job ahora imprime solo metadatos de hallazgos y mantiene el fallo.
- Astro 7.5.5 y las integraciones/overrides resueltos por npm: instalación, typecheck y build aprobados, npm audit reportó 0 vulnerabilidades en el candidato. Se incorporaron package.json y package-lock.json generados por el runner, con la prueba de HTML corregida para estados sin formulario renderizado. Revalidar el commit final.

### Triage de secretos históricos
Los dos hallazgos de Gitleaks se verificaron en el archivo de pruebas del commit 7f6d2cb: uno es un UUID de solicitud ficticio y el otro un secreto sintético de configuración de prueba. No son credenciales del servicio. Se reemplazaron los fixtures actuales por generación aleatoria y se excluyeron únicamente sus dos fingerprints históricos. El resto del escaneo sigue activo. No se reescribió el historial ni se modificaron secretos del hosting.

### Segunda ronda CodeQL
Se corrigieron URLs de vista previa antes de renderizar, almacenamiento de PII en sesión/avisos flash, escritura de propiedades dinámicas al parsear cookies, logs de diagnóstico y lectura de archivos mediante un mismo descriptor (O_NOFOLLOW cuando disponible). La expresión de hashes CSP analiza únicamente HTML estático confiable, no sanitiza datos externos: revisar como falso positivo de filtrado de tags. La validación del formulario de login en cliente no sustituye la autorización del backend; el servidor comprueba de manera independiente credenciales y roles. Se incorporó rate limiting compartido para operaciones sensibles en PostgreSQL usando HMAC para las claves y UPSERT atómico. El límite global anterior permanece local y requiere protección perimetral distribuida para tráfico masivo.

### MFA del administrador (TOTP, opt-in)
- Generá la semilla en una terminal local confiable: `node --input-type=module -e "import {generateTotpSecret} from './server/totp.mjs'; console.log(generateTotpSecret())"`. No ejecutes esto en CI, no compartas la salida ni la guardes en Git.
- Inscribí manualmente esa semilla en una app de autenticación: TOTP de 6 dígitos, SHA-1, 30 segundos. Guardá una copia de recuperación cifrada fuera del servidor.
- En staging, configurá `ADMIN_TOTP_SECRET` y `ADMIN_TOTP_REQUIRED=true` como secretos de entorno, reiniciá y probá el acceso. Luego activá en producción tras confirmar la inscripción. La presencia de una semilla válida activa MFA incluso si REQUIRED es false; REQUIRED=true sin semilla impide arrancar. Todas las instancias deben compartir la misma configuración. La activación invalida sesiones administrativas anteriores; los clientes no cambian. Los códigos se consumen atómicamente y no se pueden reutilizar. Rotar la semilla invalida sesiones con el tag anterior. No existe bypass mediante recuperación de contraseña.
- Recuperación ante pérdida de dispositivo: restaurar la semilla desde la copia cifrada o provisionar otra mediante acceso de operador al gestor de secretos, nunca mediante un endpoint público. No desactivar MFA como rutina.
- Estado: implementación y pruebas automatizadas; el enrolamiento real, sincronización de relojes y activación en hosting quedan bajo control del operador.

### Verificación en navegador
El workflow Security verification añade Chromium real (Playwright fijado a 1.66.1 en un directorio temporal, sin alterar el lockfile de la tienda). Ejecuta la compilación de producción detrás de un proxy HTTPS local con certificado efímero, SQLite en memoria, contraseña y semilla MFA generadas para cada ejecución. Comprueba hidratación, CSP, búsqueda con entrada sintética, carrito, bloqueo de rutas administrativas, MFA, cookies, ausencia de perfiles en almacenamiento local y CSRF/logout. Bloquea solicitudes del navegador a orígenes externos. No utiliza datos ni servicios reales. Los resultados deben revisarse en Actions.

### Resultados verificados (fase navegador y TLS)
En baeba46: npm audit 0, typecheck y build aprobados en Node 22/24, 58 pruebas aprobadas y una omitida por ejecutarse en PostgreSQL separado (aprobado). En b8354ef: Chromium bajo HTTPS aprobado (hidratación, entrada de búsqueda escapada, carrito, MFA, cookies y CSRF/logout, bloqueo CSP de inline no autorizado); CI, PostgreSQL y Gitleaks aprobados. CodeQL: 2 observaciones restantes (regex que extrae scripts de HTML estático confiable, no filtro de HTML de usuario; validación de login del cliente, no control de autorización). ZAP: 62 PASS, 0 FAIL, 6 WARN; el job sigue marcando advertencias como fallo. La prueba de búsqueda y CSRF del navegador aporta evidencia puntual, no una certificación global. El wildcard HTTPS de imágenes remotas es intencional por compatibilidad, COEP puede bloquear imágenes sin CORS/CORP, y no-store en autenticación es deliberado. Se normaliza PostgreSQL remoto a sslmode=verify-full en producción y se rechazan opciones TLS inseguras/ambiguas; PostgreSQL loopback puede seguir sin TLS. Si tu proveedor usa CA privada, configura la CA confiable antes de desplegar. No se probó la conexión TLS al proveedor real ni se modificó producción.
