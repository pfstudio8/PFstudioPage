import crypto from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';

const MAX_SMTP_BUFFER_BYTES = 64 * 1024;

function sanitizeHeader(value) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
}

function dotStuffBody(content) {
  return String(content ?? '')
    .replace(/\r\n|\r|\n/g, '\r\n')
    .replace(/^\./gm, '..');
}

function extractEmailAddress(fromHeader) {
  const clean = sanitizeHeader(fromHeader);
  const match = clean.match(/<([^>]+)>/);
  return match ? match[1].trim() : clean;
}

function assertSafeSmtpAddress(addr, label) {
  const value = String(addr ?? '').trim();
  if (!value || value.length > 254 || /[\r\n\0\s<>]/.test(value) || !value.includes('@')) {
    throw new Error(`Dirección SMTP inválida (${label}).`);
  }
  return value;
}

function redactForOutbox(tipo, subject) {
  if (tipo === 'verificacion') {
    return {
      subject: 'Correo de verificación enviado — PFstudio',
      text: '[Contenido redactado por seguridad]',
      html: '<p>[Contenido redactado por seguridad]</p>',
      actionUrl: null,
    };
  }
  if (tipo === 'recuperacion') {
    return {
      subject: 'Correo de recuperación de contraseña — PFstudio',
      text: '[Contenido redactado por seguridad]',
      html: '<p>[Contenido redactado por seguridad]</p>',
      actionUrl: null,
    };
  }
  return {
    subject: sanitizeHeader(subject).slice(0, 200),
    text: '[Notificación registrada]',
    html: '<p>[Notificación registrada]</p>',
    actionUrl: null,
  };
}

function createSmtpReader(socket) {
  let buffer = '';
  const queue = [];
  let waiting = null;
  let overflowErr = null;
  let queuedBytes = 0;

  socket.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    if (Buffer.byteLength(buffer, 'utf8') > MAX_SMTP_BUFFER_BYTES) {
      overflowErr = new Error('Respuesta SMTP excede el tamaño máximo permitido.');
      socket.destroy(overflowErr);
      return;
    }
    let idx;
    while ((idx = buffer.indexOf('\r\n')) !== -1) {
      const line = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      if (waiting) {
        const resolve = waiting;
        waiting = null;
        resolve(line);
      } else {
        queuedBytes += Buffer.byteLength(line, 'utf8') + 2;
        if (queuedBytes > MAX_SMTP_BUFFER_BYTES || queue.length >= 100) {
          overflowErr = new Error('Respuesta SMTP excede el tamaño máximo permitido.');
          socket.destroy();
          return;
        }
        queue.push(line);
      }
    }
  });

  async function readLine() {
    if (overflowErr) throw overflowErr;
    if (queue.length > 0) {
      const line = queue.shift();
      queuedBytes -= Buffer.byteLength(line, 'utf8') + 2;
      return line;
    }
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        socket.removeListener('error', onErr);
        socket.removeListener('close', onClose);
        socket.removeListener('timeout', onTimeout);
      };
      const onErr = (err) => {
        waiting = null;
        cleanup();
        reject(err);
      };
      const onClose = () => {
        waiting = null;
        cleanup();
        reject(overflowErr || new Error('Conexión SMTP cerrada inesperadamente.'));
      };
      const onTimeout = () => {
        waiting = null;
        cleanup();
        socket.destroy();
        reject(new Error('Tiempo de espera agotado en la conexión SMTP.'));
      };
      socket.once('error', onErr);
      socket.once('close', onClose);
      socket.once('timeout', onTimeout);
      waiting = (line) => {
        cleanup();
        resolve(line);
      };
    });
  }

  async function readResponse() {
    const lines = [];
    while (true) {
      const line = await readLine();
      lines.push(line);
      if (lines.length > 100) {
        throw new Error('Respuesta SMTP multilínea demasiado extensa.');
      }
      if (line.length >= 4 && line[3] === ' ') {
        return { code: Number(line.slice(0, 3)), text: lines.join('\n') };
      }
    }
  }

  return { readResponse };
}

async function sendViaSmtp(smtp, { to, subject, text, html }) {
  const timeoutMs = 10000;
  const requireTls = smtp.requireTls !== false;
  const socket = smtp.secure
    ? tls.connect({ host: smtp.host, port: smtp.port, servername: smtp.host })
    : net.connect({ host: smtp.host, port: smtp.port });
  socket.setTimeout(timeoutMs);

  await new Promise((resolve, reject) => {
    const onConnect = () => {
      socket.removeListener('error', onError);
      socket.removeListener('timeout', onTimeout);
      resolve();
    };
    const onError = (err) => {
      socket.removeListener('connect', onConnect);
      socket.removeListener('timeout', onTimeout);
      socket.destroy();
      reject(err);
    };
    const onTimeout = () => {
      socket.removeListener('connect', onConnect);
      socket.removeListener('error', onError);
      socket.destroy();
      reject(new Error('Tiempo de espera agotado al conectar con el servidor SMTP.'));
    };
    socket.once(smtp.secure ? 'secureConnect' : 'connect', onConnect);
    socket.once('error', onError);
    socket.once('timeout', onTimeout);
  });

  let activeSocket = socket;
  let reader = createSmtpReader(activeSocket);
  let tlsActive = Boolean(smtp.secure);

  async function sendRaw(command) {
    activeSocket.write(`${command}\r\n`);
    return reader.readResponse();
  }

  async function cmd(command, expectedCodes) {
    const res = await sendRaw(command);
    if (!expectedCodes.includes(res.code)) {
      throw new Error(`SMTP error (${res.code}): ${res.text}`);
    }
    return res;
  }

  try {
    const greeting = await reader.readResponse();
    if (greeting.code !== 220) {
      throw new Error(`SMTP greeting error: ${greeting.text}`);
    }

    let ehlo = await cmd('EHLO pfstudio.local', [250]);

    if (!tlsActive) {
      const supportsStartTls = ehlo.text.toUpperCase().includes('STARTTLS');
      if (supportsStartTls) {
        await cmd('STARTTLS', [220]);
        const upgraded = tls.connect({
          socket: activeSocket,
          servername: smtp.host,
        });
        upgraded.setTimeout(timeoutMs);
        await new Promise((resolve, reject) => {
          const cleanup = () => {
            upgraded.removeListener('secureConnect', onSecure);
            upgraded.removeListener('error', onErr);
            upgraded.removeListener('timeout', onTo);
          };
          const onSecure = () => {
            cleanup();
            resolve();
          };
          const onErr = (err) => {
            cleanup();
            upgraded.destroy();
            reject(err);
          };
          const onTo = () => {
            cleanup();
            upgraded.destroy();
            reject(new Error('Tiempo de espera agotado en negociación STARTTLS.'));
          };
          upgraded.once('secureConnect', onSecure);
          upgraded.once('error', onErr);
          upgraded.once('timeout', onTo);
        });
        activeSocket = upgraded;
        tlsActive = true;
        reader = createSmtpReader(activeSocket);
        ehlo = await cmd('EHLO pfstudio.local', [250]);
      } else if (requireTls) {
        throw new Error(
          'El servidor SMTP no anunció STARTTLS; se abortó el envío para proteger credenciales y tokens.',
        );
      }
    }

    if (smtp.user && smtp.pass) {
      const ehloUpper = ehlo.text.toUpperCase();
      const prefersLoginOnly =
        ehloUpper.includes('AUTH') && ehloUpper.includes('LOGIN') && !ehloUpper.includes('PLAIN');

      if (!prefersLoginOnly) {
        const authPayload = Buffer.from(`\0${smtp.user}\0${smtp.pass}`, 'utf8').toString('base64');
        const plainRes = await sendRaw(`AUTH PLAIN ${authPayload}`);
        if (plainRes.code !== 235) {
          await cmd('AUTH LOGIN', [334]);
          await cmd(Buffer.from(smtp.user, 'utf8').toString('base64'), [334]);
          await cmd(Buffer.from(smtp.pass, 'utf8').toString('base64'), [235]);
        }
      } else {
        await cmd('AUTH LOGIN', [334]);
        await cmd(Buffer.from(smtp.user, 'utf8').toString('base64'), [334]);
        await cmd(Buffer.from(smtp.pass, 'utf8').toString('base64'), [235]);
      }
    }

    const cleanFrom = sanitizeHeader(smtp.from);
    const fromAddr = assertSafeSmtpAddress(extractEmailAddress(cleanFrom), 'From');
    const cleanTo = assertSafeSmtpAddress(sanitizeHeader(to), 'To');
    const cleanSubject = sanitizeHeader(subject);

    await cmd(`MAIL FROM:<${fromAddr}>`, [250]);
    await cmd(`RCPT TO:<${cleanTo}>`, [250, 251]);
    await cmd('DATA', [354]);

    const boundary = `pfstudio_${crypto.randomBytes(12).toString('hex')}`;
    const fromDomain = (fromAddr.split('@')[1] || 'pfstudio.local').replace(/[^a-zA-Z0-9.-]/g, '');
    const messageId = `<${crypto.randomUUID()}@${fromDomain}>`;
    const message = [
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: ${messageId}`,
      `From: ${cleanFrom}`,
      `To: <${cleanTo}>`,
      `Subject: =?UTF-8?B?${Buffer.from(cleanSubject, 'utf8').toString('base64')}?=`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset=UTF-8',
      '',
      dotStuffBody(text),
      '',
      `--${boundary}`,
      'Content-Type: text/html; charset=UTF-8',
      '',
      dotStuffBody(html),
      '',
      `--${boundary}--`,
      '.',
    ].join('\r\n');

    await cmd(message, [250]);
    await cmd('QUIT', [221]);
  } catch (err) {
    activeSocket.destroy();
    throw err;
  } finally {
    if (!activeSocket.destroyed) {
      activeSocket.end();
    }
  }
}

export async function dispatchEmail(
  db,
  config,
  { to, subject, text, html, actionUrl = null, tipo = 'notificacion' },
) {
  const hasSmtp = Boolean(config?.smtp?.host && config?.smtp?.user && config?.smtp?.pass);
  let estado = 'simulado_local';
  let internalError = null;

  if (hasSmtp) {
    try {
      await sendViaSmtp(config.smtp, { to, subject, text, html });
      estado = 'enviado_smtp';
    } catch (err) {
      estado = 'error';
      internalError = 'No se pudo completar la entrega SMTP.';
      console.error('[SMTP Error]', err?.code || err?.name || 'Error');
    }
  } else if (!config?.allowDevEmailPreview) {
    console.warn(
      '[SMTP] Correo no enviado (SMTP sin configurar). Completá SMTP_HOST, SMTP_USER y SMTP_PASS en .env y reiniciá el servidor.',
    );
  }

  // Never persist raw verification/reset links or 6-digit OTPs in email_outbox
  const safeOutbox = redactForOutbox(tipo, subject);
  const info = await db.run(
    `INSERT INTO email_outbox (para_email, asunto, cuerpo_texto, cuerpo_html, enlace_accion, tipo, estado, error_detalle)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      to,
      safeOutbox.subject,
      safeOutbox.text,
      safeOutbox.html,
      safeOutbox.actionUrl,
      tipo,
      estado,
      internalError ? internalError.slice(0, 300) : null,
    ],
  );

  // Opportunistic retention cap on email_outbox (keep latest 500 entries)
  try {
    await db.run(
      `DELETE FROM email_outbox
       WHERE id NOT IN (SELECT id FROM email_outbox ORDER BY id DESC LIMIT 500)`,
    );
  } catch {
    // Ignore retention pruning errors
  }

  // Strictly block leaking previewUrl on SMTP errors or unless explicitly enabled in dev/test
  const canExposePreview =
    Boolean(config?.allowDevEmailPreview) && !config?.isProduction && estado === 'simulado_local';

  return {
    outboxId: Number(info.lastInsertRowid),
    estado,
    errorDetalle: estado === 'error' ? 'No se pudo entregar el correo en este momento.' : null,
    previewUrl: canExposePreview ? actionUrl : null,
  };
}
