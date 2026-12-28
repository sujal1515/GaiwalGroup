export interface Picture { key: string; name: string; id?: string }
const LIMIT = 3.8 * 1024 * 1024; // the host refuses a request over 4.5 MB

/** Sends a picture. One that is too heavy is made smaller here first. */
export const upload = async (file: File): Promise<Picture> => {
  let body: Blob = file;
  if (file.size > LIMIT || !/^image\/(jpeg|png|webp)$/.test(file.type)) {
    const img = await createImageBitmap(file).catch(() => { throw new Error('This file could not be read as a picture. Use a JPEG, PNG or WebP.'); });
    const k = Math.min(1, 2400 / Math.max(img.width, img.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    body = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('This picture could not be prepared.'))), 'image/jpeg', 0.9));
  }
  const r = await fetch(`/api/admin/media?name=${encodeURIComponent(file.name)}`, { method: 'POST', body, headers: { 'content-type': 'application/octet-stream' } });
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(b.error ?? 'The upload did not work. Please try again.');
  return b;
};
