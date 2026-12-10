const MAX_INPUT = 4 * 1024 * 1024;

// Re-encode instead of trusting the extension or sharing the original EXIF location.
export async function preparePhoto(file: File): Promise<Blob> {
  if (!file.size || file.size > MAX_INPUT) throw new Error('Choose a JPEG photo under 4 MB.');
  const bytes = new Uint8Array(await file.slice(0, 3).arrayBuffer());
  if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw new Error('Only JPEG photos can be entered into evidence.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => { throw new Error('The clerk could not read this photo. Choose another JPEG.'); });
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 32_000_000) throw new Error('This photo is too large. Choose a smaller JPEG.');
    const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Photo processing is unavailable on this device.');
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob?.type === 'image/jpeg' ? resolve(blob) : reject(new Error('Unable to prepare this photo.')), 'image/jpeg', 0.84));
  } finally { URL.revokeObjectURL(url); }
}
