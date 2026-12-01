/**
 * Optimize uploaded or pasted images into clean JPEG/PNG Data URLs
 * so IndexedDB and vector PDFs stay crisp and lightweight.
 */
export async function optimizeImageFile(
  file: Blob,
  maxWidth = 1280,
  maxHeight = 960,
  quality = 0.85,
  preserveTransparency = false,
): Promise<string> {
  const rawDataUrl = await blobToDataUrl(file);
  const isSvg = file.type === 'image/svg+xml' || rawDataUrl.startsWith('data:image/svg+xml');
  const isPng = file.type === 'image/png' || preserveTransparency;

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let width = img.naturalWidth || img.width || 600;
      let height = img.naturalHeight || img.height || 400;

      if (width > maxWidth || height > maxHeight) {
        const ratio = Math.min(maxWidth / width, maxHeight / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }

      if (!isPng && !isSvg) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
      }
      ctx.drawImage(img, 0, 0, width, height);

      const outputMime = isPng || isSvg ? 'image/png' : 'image/jpeg';
      resolve(canvas.toDataURL(outputMime, quality));
    };
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = rawDataUrl;
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error || new Error('File read error'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Generates a crisp default PNG monogram logo for PDFs when user hasn't uploaded a custom logo.
 */
export function generateMonogramLogoPng(companyName: string, bgHex: string): string {
  const initials = (companyName || 'MOM')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || 'MM';

  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Rounded rectangle
  const r = 28;
  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(160 - r, 0);
  ctx.quadraticCurveTo(160, 0, 160, r);
  ctx.lineTo(160, 160 - r);
  ctx.quadraticCurveTo(160, 160, 160 - r, 160);
  ctx.lineTo(r, 160);
  ctx.quadraticCurveTo(0, 160, 0, 160 - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.fill();

  // Accent corner dot
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.arc(132, 28, 12, 0, Math.PI * 2);
  ctx.fill();

  // Initials text
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 64px "Be Vietnam Pro", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, 80, 86);

  return canvas.toDataURL('image/png');
}
