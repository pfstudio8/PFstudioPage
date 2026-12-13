import net from 'node:net';
import tls from 'node:tls';

function sanitizeHeader(value) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
}

function dotStuffBody(content) {
  return String(content ?? '')
    .replace(/\r?\n/g, '\r\n')
    .replace(/^\./gm, '..');
}

function extractEmailAddress(fromHeader) {
  const clean = sanitizeHeader(fromHeader);
  const match = clean.match(/<([^>]+)>/);
  return match ? match[1].trim() : clean;
}

function createSmtpReader(socket) {
  let buffer = '';
  const queue = [];
  let waiting = null;

  socket.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    let idx;
    while ((idx = buffer.indexOf('\r\n')) !== -1) {
      const line = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      if (waiting) {
        const resolve = waiting;
        waiting = null;
        resolve(line);
      } else {
        queue.push(line);
      }
    }
  });

  async function readLine() {
    if (queue.length > 0) return queue.shift();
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
        reject(new Error('Conexión SMTP cerrada inesperadamente.'));
      };
      const onTimeout = () => {
        waiting = null;
        cleanup();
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
      if (line.length >= 4 && line[3] === ' ') {
        return { code: Number(line.slice(0, 3)), text: lines.join('\n') };
      }
    }
  }

  return { readResponse };
}

async function sendViaSmtp(smtp, { to, subject, text, html }) {
  const timeoutMs = Number(smtp.timeoutMs || 10000);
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
      reject(err);
    };
    const onTimeout = () => {
      socket.removeListener('connect', onConnect);
      socket.removeListener('error', onError);
      reject(new Error('Tiempo de espera agotado al conectar con el servidor SMTP.'));
    };
    socket.once('connect', onConnect);
    socket.once('error', onError);
    socket.once('timeout', onTimeout);
  });

  let activeSocket = socket;
  let reader = createSmtpReader(activeSocket);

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

    if (!smtp.secure && ehlo.text.toUpperCase().includes('STARTTLS')) {
      await cmd('STARTTLS', [220]);
      activeSocket = tls.connect({
        socket: activeSocket,
        servername: smtp.host,
      });
      activeSocket.setTimeout(timeoutMs);
      await new Promise((resolve, reject) => {
        activeSocket.once('secureConnect', resolve);
        activeSocket.once('error', reject);
      });
      reader = createSmtpReader(activeSocket);
      ehlo = await cmd('EHLO pfstudio.local', [250]);
    }

    if (smtp.user && smtp.pass) {
      const ehloUpper = ehlo.text.toUpperCase();
      const prefersLoginOnly = ehloUpper.includes('AUTH') && ehloUpper.includes('LOGIN') && !ehloUpper.includes('PLAIN');

      if (!prefersLoginOnly) {
        const authPayload = Buffer.from(`\0${smtp.user}\0${smtp.pass}`, 'utf8').toString('base64');
        const plainRes = await sendRaw(`AUTH PLAIN ${authPayload}`);
        if (plainRes.code !== 235) {
          // Fall back to AUTH LOGIN if PLAIN is not accepted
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
    const fromAddr = extractEmailAddress(cleanFrom);
    const cleanTo = sanitizeHeader(to);
    const cleanSubject = sanitizeHeader(subject);

    await cmd(`MAIL FROM:<${fromAddr}>`, [250]);
    await cmd(`RCPT TO:<${cleanTo}>`, [250, 251]);
    await cmd('DATA', [354]);

    const boundary = `pfstudio_${Date.now()}`;
    const message = [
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
  } finally {
    activeSocket.end();
  }
}

export async function dispatchEmail(db, config, { to, subject, text, html, actionUrl = null, tipo = 'notificacion' }) {
  const hasSmtp = Boolean(config.smtp.host && config.smtp.user);
  let estado = 'simulado_local';
  let errorDetalle = null;

  if (hasSmtp) {
    try {
      await sendViaSmtp(config.smtp, { to, subject, text, html });
      estado = 'enviado_smtp';
    } catch (err) {
      estado = 'error';
      errorDetalle = err instanceof Error ? err.message : String(err);
    }
  }

  const info = await db.run(
    `INSERT INTO email_outbox (para_email, asunto, cuerpo_texto, cuerpo_html, enlace_accion, tipo, estado, error_detalle)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [to, subject, text, html, actionUrl, tipo, estado, errorDetalle],
  );

  return {
    outboxId: Number(info.lastInsertRowid),
    estado,
    errorDetalle,
    previewUrl: estado !== 'enviado_smtp' ? actionUrl : null,
  };
}
