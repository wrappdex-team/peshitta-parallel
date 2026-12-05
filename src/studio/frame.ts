/**
 * A photo the reader attaches to one video request. It stays in this tab.
 * Nothing here is stored on INjeel.
 */
export const FRAME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const FRAME_MAX_BYTES = 12 * 1024 * 1024;
const MAX_EDGE = 1280;
const MAX_DATA_URL = 1_400_000;

export function frameFileError(file: { type: string; size: number }) {
  if (!FRAME_TYPES.includes(file.type as (typeof FRAME_TYPES)[number]))
    return "Use a JPEG, PNG, or WebP photo.";
  if (file.size < 1) return "That photo is empty.";
  if (file.size > FRAME_MAX_BYTES) return "That photo is over 12 MB. Choose a smaller one.";
  return null;
}

/** Resize and compress in the browser so the provider request stays small. */
export async function prepareFrame(
  file: File,
): Promise<{ ok: true; mime: "image/jpeg"; dataUrl: string } | { ok: false; error: string }> {
  const bad = frameFileError(file);
  if (bad) return { ok: false, error: bad };
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { ok: false, error: "That photo could not be read. Try a JPEG, PNG, or WebP." };
  }
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return { ok: false, error: "This browser could not prepare that photo." };
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let quality = 0.86;
    let dataUrl = canvas.toDataURL("image/jpeg", quality);
    while (dataUrl.length > MAX_DATA_URL && quality > 0.5) {
      quality -= 0.12;
      dataUrl = canvas.toDataURL("image/jpeg", quality);
    }
    if (dataUrl.length > MAX_DATA_URL)
      return { ok: false, error: "That photo is still too large after compressing. Try another." };
    return { ok: true, mime: "image/jpeg", dataUrl };
  } finally {
    bitmap.close();
  }
}
