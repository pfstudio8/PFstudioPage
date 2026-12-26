import { notifyError, notifySuccess } from '@shared/ui/notifications/notification.controller';

// Print coordinates refer to the 1536 × 1024 studio photograph.
const printX = 600;
const printY = 320;

export function initPrintPreview(root: HTMLElement) {
  const scene = root.querySelector<HTMLElement>('.hero-scene')!;
  const photos = [...root.querySelectorAll<HTMLImageElement>('.hero-photo')];
  const tools = root.querySelector<HTMLElement>('.print-tools')!;
  const name = tools.querySelector('input')!;
  const choices = [...tools.querySelectorAll<HTMLButtonElement>('.print-choices button')];
  const save = tools.querySelector<HTMLButtonElement>('.print-save')!;
  const canvas = root.querySelector<HTMLCanvasElement>('.bag-print')!;
  const preview = canvas.getContext('2d');
  // Keep the full print for export and downsample it for the screen.
  const original = document.createElement('canvas');
  original.width = canvas.width;
  original.height = canvas.height;
  const ctx = original.getContext('2d');
  if (!ctx || !preview) return;

  let active = choices[0];
  const star = new Path2D('M0 -48Q4 -4 42 0Q4 4 0 48Q-4 4 -42 0Q-4 -4 0 -48Z');

  function syncSceneTheme() {
    const theme = active.dataset.theme || 'flor';
    const ink = active.dataset.ink || '#123ac9';
    scene.style.setProperty('--scene-accent', ink);
    for (const photo of photos) {
      const isMatch = photo.dataset.theme === theme;
      photo.dataset.active = isMatch ? 'true' : 'false';
      if (isMatch) photo.removeAttribute('aria-hidden');
      else photo.setAttribute('aria-hidden', 'true');
    }
  }

  function draw(c: CanvasRenderingContext2D) {
    const art = active.querySelector('img')!;
    const ink = active.dataset.ink!;
    const text = name.value.trim() || 'Sofía';
    c.clearRect(0, 0, original.width, original.height);
    c.save();
    c.translate(380, 152);
    c.rotate(-.065);
    c.textAlign = 'center';
    c.font = '188px Shrikhand, serif';
    const size = Math.min(188, 188 * 616 / c.measureText(text).width);
    c.font = size + 'px Shrikhand, serif';
    const metrics = c.measureText(text);
    const baseline = (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
    c.fillStyle = '#ffca16';
    c.fillText(text, 4, baseline + 8);
    c.fillStyle = ink;
    c.fillText(text, 0, baseline);
    c.restore();

    if (art.naturalWidth) c.drawImage(art, 192, 242, 376, 376);
    for (const [x, y, scale, color] of [
      [132, 350, 1.17, ink], [158, 530, .65, '#ffbd00'],
      [588, 280, .83, '#ffbd00'], [632, 460, 1.1, ink],
    ] as const) {
      c.save();
      c.translate(x, y);
      c.scale(scale, scale);
      c.fillStyle = color;
      c.fill(star);
      c.restore();
    }
  }

  tools.hidden = false;
  const render = () => {
    const w = Math.max(1, Math.round(canvas.clientWidth * window.devicePixelRatio));
    if (w !== canvas.width) {
      canvas.width = w;
      canvas.height = Math.round(w * original.height / original.width);
    }
    preview.clearRect(0, 0, canvas.width, canvas.height);
    preview.imageSmoothingQuality = 'high';
    preview.drawImage(original, 0, 0, canvas.width, canvas.height);
  };
  const update = () => {
    draw(ctx);
    render();
  };
  new ResizeObserver(render).observe(canvas);
  name.addEventListener('input', update);
  for (const choice of choices) {
    choice.querySelector('img')!.addEventListener('load', update);
    choice.addEventListener('click', () => {
      if (choice === active) return;
      active.setAttribute('aria-pressed', 'false');
      active = choice;
      active.setAttribute('aria-pressed', 'true');
      syncSceneTheme();
      update();
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        canvas.animate(
          [
            { transform: 'scale(.91) rotate(-4deg)', opacity: .5 },
            { transform: 'scale(1.035) rotate(1deg)', offset: .65 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: 320, easing: 'ease-out' },
        );
      }
    });
  }
  syncSceneTheme();
  update();
  const ready = document.fonts.load('188px Shrikhand').then(update, update);

  save.addEventListener('click', async () => {
    save.disabled = true;
    try {
      const photoBase = active.dataset.photoBase || '/images/taller';
      const photo = new Image();
      photo.src = `${photoBase}-1536.webp`;
      await Promise.all([ready, photo.decode(), active.querySelector('img')!.decode()]);
      const png = document.createElement('canvas');
      png.width = photo.naturalWidth;
      png.height = photo.naturalHeight;
      const output = png.getContext('2d')!;
      output.fillStyle = '#d9efff';
      output.fillRect(0, 0, png.width, png.height);
      output.drawImage(photo, 0, 0);
      output.globalCompositeOperation = 'multiply';
      output.drawImage(original, printX, printY);
      const blob = await new Promise<Blob | null>((resolve) => png.toBlob(resolve));
      if (!blob) throw new Error('PNG');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      const themeSlug = active.dataset.theme || 'estampa';
      link.download = `PFstudio-mi-estampa-${themeSlug}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      notifySuccess('Tu muestra está lista', 'Podés compartir el PNG con el taller al hacer tu pedido.');
    } catch {
      notifyError('No pudimos guardar tu muestra', 'Volvé a intentar la descarga en unos segundos.');
    } finally {
      save.disabled = false;
    }
  });
}
