const PALETTE = {
  canvas: '#ECEFF4',
  paper: '#FFFFFF',
  surface: '#F8F9FB',
  border: '#E2E6ED',
  ink: '#0E1014',
  inkSoft: '#1B1F27',
  inkMuted: '#646D7A',
  inkSubtle: '#8B94A3',
  primary: '#C80E68',
  primarySoft: '#FDF2F7',
  primaryBorder: '#F5CBE0',
  successBg: '#E6F4EA',
  successInk: '#137333',
  cyan: '#00A1E4',
  magenta: '#E20074',
  yellow: '#F7C600',
};

const FONT_SANS =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const FONT_MONO =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace";

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatFirstName(rawName) {
  const first = String(rawName || '')
    .trim()
    .split(/\s+/)[0];
  if (!first) return '';
  return first.charAt(0).toUpperCase() + first.slice(1);
}

function renderCmykDots() {
  const dot = (color) =>
    `<td style="padding:0 3px;"><div style="width:6px;height:6px;border-radius:99px;background-color:${color};font-size:0;line-height:0;">&nbsp;</div></td>`;

  return `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center">
      <tr>
        ${dot(PALETTE.cyan)}
        ${dot(PALETTE.magenta)}
        ${dot(PALETTE.yellow)}
        ${dot('rgba(255,255,255,0.45)')}
      </tr>
    </table>`;
}

function renderRobotMark() {
  return `
    <table role="presentation" width="46" height="46" cellspacing="0" cellpadding="0" border="0" align="center" style="width:46px;height:46px;background-color:${PALETTE.paper};border-radius:12px;">
      <tr>
        <td align="center" valign="middle" style="padding:0;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center">
            <tr>
              <td width="6" height="13" style="width:6px;height:13px;background-color:${PALETTE.ink};border-radius:3px;font-size:0;line-height:0;">&nbsp;</td>
              <td width="6" style="width:6px;font-size:0;line-height:0;">&nbsp;</td>
              <td width="6" height="13" style="width:6px;height:13px;background-color:${PALETTE.ink};border-radius:3px;font-size:0;line-height:0;">&nbsp;</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>`;
}

function renderEmailShell({ preheader, title, headerBadge, bodyHtml, footerHint }) {
  const safePreheader = escapeHtml(preheader);
  const safeTitle = escapeHtml(title);
  const safeBadge = escapeHtml(headerBadge || 'Sublimaciones a pedido');
  const safeFooterHint = escapeHtml(
    footerHint || 'Si no solicitaste este correo, podés ignorarlo con tranquilidad.',
  );

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="light" />
    <meta name="supported-color-schemes" content="light" />
    <title>${safeTitle}</title>
  </head>
  <body style="margin:0;padding:0;background-color:${PALETTE.canvas};color:${PALETTE.ink};font-family:${FONT_SANS};-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${PALETTE.canvas};">
      ${safePreheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
    </div>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:${PALETTE.canvas};width:100%;margin:0;padding:0;">
      <tr>
        <td align="center" style="padding:36px 16px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:480px;width:100%;background-color:${PALETTE.paper};border:1px solid ${PALETTE.border};border-radius:16px;overflow:hidden;">
            <!-- Dark Press-Ink Studio Header -->
            <tr>
              <td align="center" style="padding:30px 28px 26px 28px;background-color:${PALETTE.ink};">
                ${renderRobotMark()}
                <p style="margin:14px 0 4px 0;font-family:${FONT_SANS};font-size:20px;font-weight:800;letter-spacing:-0.03em;color:${PALETTE.paper};line-height:1.1;">
                  PFstudio
                </p>
                <p style="margin:0 0 14px 0;font-family:${FONT_SANS};font-size:12px;font-weight:500;color:${PALETTE.inkSubtle};line-height:1.3;">
                  ${safeBadge}
                </p>
                ${renderCmykDots()}
              </td>
            </tr>

            <!-- Calibrated CMYK Hairline Seam -->
            <tr>
              <td style="padding:0;line-height:0;font-size:0;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td width="25%" height="3" style="background-color:${PALETTE.cyan};height:3px;font-size:0;line-height:0;">&nbsp;</td>
                    <td width="25%" height="3" style="background-color:${PALETTE.magenta};height:3px;font-size:0;line-height:0;">&nbsp;</td>
                    <td width="25%" height="3" style="background-color:${PALETTE.yellow};height:3px;font-size:0;line-height:0;">&nbsp;</td>
                    <td width="25%" height="3" style="background-color:${PALETTE.inkSoft};height:3px;font-size:0;line-height:0;">&nbsp;</td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Main Ticket Body -->
            <tr>
              <td align="center" style="padding:34px 28px 30px 28px;background-color:${PALETTE.paper};">
                ${bodyHtml}
              </td>
            </tr>

            <!-- Subtle Ticket Perforation & Minimal Footer -->
            <tr>
              <td style="padding:0 28px;background-color:${PALETTE.paper};">
                <div style="border-top:1px dashed ${PALETTE.border};height:1px;font-size:0;line-height:0;">&nbsp;</div>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:18px 28px 24px 28px;background-color:${PALETTE.paper};">
                <p style="margin:0 0 6px 0;font-family:${FONT_SANS};font-size:12px;line-height:1.5;color:${PALETTE.inkMuted};">
                  ${safeFooterHint}
                </p>
                <p style="margin:0;font-family:${FONT_SANS};font-size:11px;line-height:1.4;color:${PALETTE.inkSubtle};">
                  PFstudio &middot; CABA, envíos a todo el país
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function buildVerificationOtpEmail({ nombre, otpCode, ttlHours, isResend = false }) {
  const firstName = formatFirstName(nombre);
  const safeGreeting = firstName ? `Hola, ${escapeHtml(firstName)}` : 'Hola';
  const subject = isResend
    ? `Tu nuevo código es ${otpCode} — PFstudio`
    : `Tu código de verificación es ${otpCode} — PFstudio`;

  const subtitle = isResend
    ? 'Generamos un nuevo código para activar tu cuenta.'
    : 'Usá este código para confirmar tu correo y entrar a PFstudio.';

  const bodyHtml = `
    <h1 style="margin:0 0 8px 0;font-family:${FONT_SANS};font-size:23px;font-weight:700;line-height:1.2;letter-spacing:-0.025em;color:${PALETTE.ink};">
      ${safeGreeting}
    </h1>
    <p style="margin:0 0 26px 0;font-family:${FONT_SANS};font-size:15px;line-height:1.55;color:${PALETTE.inkMuted};max-width:340px;">
      ${subtitle}
    </p>

    <!-- Tactile Specimen OTP Card (single double-click selectable) -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px 0;background-color:${PALETTE.primarySoft};border:1px solid ${PALETTE.primaryBorder};border-radius:12px;">
      <tr>
        <td align="center" style="padding:24px 16px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="background-color:${PALETTE.paper};border:1px solid ${PALETTE.border};border-radius:10px;">
            <tr>
              <td align="center" style="padding:14px 26px 14px 36px;font-family:${FONT_MONO};font-size:34px;font-weight:700;letter-spacing:0.32em;color:${PALETTE.ink};line-height:1.1;">
                ${escapeHtml(otpCode)}
              </td>
            </tr>
          </table>
          <p style="margin:12px 0 0 0;font-family:${FONT_SANS};font-size:12px;font-weight:500;color:${PALETTE.primary};">
            Hacé doble clic sobre el número para copiarlo
          </p>
        </td>
      </tr>
    </table>

    <p style="margin:0;font-family:${FONT_SANS};font-size:12px;line-height:1.5;color:${PALETTE.inkSubtle};">
      Vence en <strong style="color:${PALETTE.inkMuted};">${escapeHtml(ttlHours)} horas</strong> &middot; Uso único y personal
    </p>`;

  const html = renderEmailShell({
    preheader: `Tu código para PFstudio es ${otpCode}.`,
    title: subject,
    headerBadge: 'Verificación de cuenta',
    bodyHtml,
    footerHint: 'Si no creaste una cuenta en PFstudio, podés ignorar este correo.',
  });

  const text = isResend
    ? `${safeGreeting},\n\nTu nuevo código de verificación para PFstudio es: ${otpCode}\n\nIngresalo para activar tu cuenta (vence en ${ttlHours} horas).\nSi no solicitaste este código, podés ignorar este correo.`
    : `${safeGreeting},\n\nTu código de verificación para PFstudio es: ${otpCode}\n\nIngresalo para confirmar tu correo y entrar a la tienda (vence en ${ttlHours} horas).\nSi no creaste esta cuenta, podés ignorar este correo.`;

  return { subject, text, html };
}

export function buildPasswordRecoveryEmail({ nombre, resetUrl, ttlMinutes }) {
  const firstName = formatFirstName(nombre);
  const safeGreeting = firstName ? `Hola, ${escapeHtml(firstName)}` : 'Hola';
  const safeUrl = escapeHtml(resetUrl);
  const subject = 'Restablecé tu contraseña — PFstudio';

  const bodyHtml = `
    <h1 style="margin:0 0 8px 0;font-family:${FONT_SANS};font-size:23px;font-weight:700;line-height:1.2;letter-spacing:-0.025em;color:${PALETTE.ink};">
      ${safeGreeting}
    </h1>
    <p style="margin:0 0 26px 0;font-family:${FONT_SANS};font-size:15px;line-height:1.55;color:${PALETTE.inkMuted};max-width:340px;">
      Tocá el botón para elegir una nueva contraseña y volver a tu cuenta.
    </p>

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 0 24px 0;">
      <tr>
        <td align="center" style="border-radius:10px;background-color:${PALETTE.primary};">
          <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 30px;font-family:${FONT_SANS};font-size:14px;font-weight:700;color:${PALETTE.paper};text-decoration:none;border-radius:10px;">
            Restablecer contraseña
          </a>
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px 0;background-color:${PALETTE.surface};border:1px solid ${PALETTE.border};border-radius:10px;">
      <tr>
        <td align="center" style="padding:12px 14px;">
          <p style="margin:0 0 4px 0;font-family:${FONT_SANS};font-size:11px;font-weight:600;color:${PALETTE.inkSubtle};">
            O copiá este enlace en tu navegador
          </p>
          <p style="margin:0;font-family:${FONT_MONO};font-size:11px;line-height:1.45;word-break:break-all;color:${PALETTE.primary};">
            <a href="${safeUrl}" style="color:${PALETTE.primary};text-decoration:none;">${safeUrl}</a>
          </p>
        </td>
      </tr>
    </table>

    <p style="margin:0;font-family:${FONT_SANS};font-size:12px;line-height:1.5;color:${PALETTE.inkSubtle};">
      Vence en <strong style="color:${PALETTE.inkMuted};">${escapeHtml(ttlMinutes)} minutos</strong> &middot; Uso único
    </p>`;

  const html = renderEmailShell({
    preheader: `Elegí una nueva contraseña para tu cuenta en PFstudio (vence en ${ttlMinutes} min).`,
    title: subject,
    headerBadge: 'Recuperación de acceso',
    bodyHtml,
    footerHint: 'Si no pediste cambiar tu contraseña, ignorá este correo; tu clave sigue intacta.',
  });

  const text = `${safeGreeting},\n\nUsá este enlace para elegir una nueva contraseña en PFstudio (vence en ${ttlMinutes} minutos):\n\n${resetUrl}\n\nSi no solicitaste el cambio, podés ignorar este correo.`;

  return { subject, text, html };
}

export function buildSmtpTestEmail({ target }) {
  const safeTarget = escapeHtml(target);
  const subject = 'Envío SMTP activo — PFstudio';

  const bodyHtml = `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 0 16px 0;">
      <tr>
        <td style="background-color:${PALETTE.successBg};color:${PALETTE.successInk};font-family:${FONT_SANS};font-size:12px;font-weight:700;padding:5px 12px;border-radius:99px;">
          Envío SMTP activo
        </td>
      </tr>
    </table>
    <h1 style="margin:0 0 8px 0;font-family:${FONT_SANS};font-size:22px;font-weight:700;line-height:1.25;letter-spacing:-0.025em;color:${PALETTE.ink};">
      Todo listo para enviar códigos OTP
    </h1>
    <p style="margin:0;font-family:${FONT_SANS};font-size:15px;line-height:1.55;color:${PALETTE.inkMuted};max-width:340px;">
      Confirmamos la entrega real en <strong style="color:${PALETTE.ink};">${safeTarget}</strong> con el diseño oficial de PFstudio.
    </p>`;

  const html = renderEmailShell({
    preheader: 'Confirmación de envío real por SMTP desde PFstudio.',
    title: subject,
    headerBadge: 'Diagnóstico de correo',
    bodyHtml,
    footerHint: 'Mensaje de prueba generado desde npm run smtp:test.',
  });

  const text = `PFstudio — Envío SMTP activo\n\nConfirmamos la entrega real en ${target}. Los códigos OTP ya se envían correctamente.`;

  return { subject, text, html };
}
