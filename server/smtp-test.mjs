import { getSharedDatabase } from './db.mjs';
import { buildSmtpTestEmail } from './email-templates.mjs';
import { getEnvConfig } from './env.mjs';
import { dispatchEmail } from './mailer.mjs';

async function main() {
  const config = getEnvConfig();
  const target = (process.argv[2] || config.smtp.user || '').trim();

  if (!config.smtp.enabled) {
    console.error(
      'SMTP no configurado: completá SMTP_HOST, SMTP_USER y SMTP_PASS en tu archivo .env.',
    );
    process.exit(1);
  }
  if (!target || !target.includes('@')) {
    console.error('Uso: npm run smtp:test -- destino@ejemplo.com');
    process.exit(1);
  }

  console.log(`Enviando correo de prueba a ${target} via ${config.smtp.host}:${config.smtp.port}...`);
  const db = await getSharedDatabase();
  try {
    const testEmail = buildSmtpTestEmail({ target });
    const result = await dispatchEmail(db, config, {
      to: target,
      ...testEmail,
      tipo: 'notificacion',
    });

    if (result.estado !== 'enviado_smtp') {
      console.error('Falló el envío SMTP:', result.errorDetalle || result.estado);
      process.exit(1);
    }

    console.log(`Envío SMTP exitoso (outboxId=${result.outboxId}). Revisá tu bandeja de entrada.`);
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error('Error al probar SMTP:', err instanceof Error ? err.message : err);
  process.exit(1);
});
