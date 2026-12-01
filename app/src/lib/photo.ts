/** diminui a foto no próprio celular até caber no limite (JPEG, padrão 300 KB) */
export async function compressPhoto(file: Blob, maxBytes = 300_000): Promise<Blob> {
  const { img, done } = await loadImage(file);
  try {
    const w0 = img.width; const h0 = img.height;
    for (const side of [1600, 1280, 1024, 800, 640]) {
      const scale = Math.min(1, side / Math.max(w0, h0));
      const c = document.createElement('canvas');
      c.width = Math.round(w0 * scale); c.height = Math.round(h0 * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      for (const q of [0.82, 0.7, 0.58, 0.46]) {
        const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', q));
        if (b && b.size <= maxBytes) return b;
      }
    }
    throw new Error('Não consegui diminuir a foto.');
  } finally { done(); }
}

async function loadImage(file: Blob): Promise<{ img: ImageBitmap | HTMLImageElement; done: () => void }> {
  if ('createImageBitmap' in window) {
    try {
      const b = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { img: b, done: () => b.close() };
    } catch { /* tenta pelo <img> */ }
  }
  const url = URL.createObjectURL(file);
  const img = new Image(); img.src = url;
  await img.decode();
  return { img, done: () => URL.revokeObjectURL(url) };
}
