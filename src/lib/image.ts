/**
 * Prepares a user's photo for use as a project cover, in the browser:
 * - accepts JPEG, PNG or WebP up to 20 MB
 * - fixes phone rotation, shrinks it to at most 1600 px on the longest side
 * - re-encodes as JPEG, which also strips hidden metadata such as GPS location
 */
export const COVER_MAX_INPUT_BYTES = 20 * 1024 * 1024;
export const COVER_MAX_EDGE = 1600;
export const COVER_MIN_EDGE = 400;
export const COVER_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type CoverImageError = "unsupported_image" | "image_too_large" | "image_too_small";

export class CoverImageProblem extends Error {
  constructor(public code: CoverImageError) {
    super(code);
  }
}

/** Fit (w, h) inside a box of `max` on the longest side, never enlarging. */
export function fitWithin(w: number, h: number, max = COVER_MAX_EDGE): { w: number; h: number } {
  const scale = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * scale), h: Math.round(h * scale) };
}

export function checkCoverFile(file: { type: string; size: number }): CoverImageError | null {
  if (!COVER_TYPES.includes(file.type)) return "unsupported_image";
  if (file.size > COVER_MAX_INPUT_BYTES) return "image_too_large";
  return null;
}

export async function prepareCoverImage(file: File): Promise<Blob> {
  const problem = checkCoverFile(file);
  if (problem) throw new CoverImageProblem(problem);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new CoverImageProblem("unsupported_image");
  }
  if (Math.max(bitmap.width, bitmap.height) < COVER_MIN_EDGE) {
    bitmap.close();
    throw new CoverImageProblem("image_too_small");
  }
  const { w, h } = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new CoverImageProblem("unsupported_image");
  ctx.fillStyle = "#ffffff"; // transparent PNGs get a white background
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85),
  );
  if (!blob) throw new CoverImageProblem("unsupported_image");
  return blob;
}
