/** Upload a creator's own cover image to the "covers" bucket (their own folder). */
import { prepareCoverImage, CoverImageProblem } from "@/lib/image";
import { requireUserId, sb, serviceError } from "./db";

/** Returns the public URL of the uploaded image. */
export async function uploadCoverImage(file: File): Promise<string> {
  const userId = await requireUserId();
  let blob: Blob;
  try {
    blob = await prepareCoverImage(file);
  } catch (e) {
    throw serviceError(e instanceof CoverImageProblem ? e.code : "unsupported_image");
  }
  const path = `${userId}/${crypto.randomUUID()}.jpg`;
  const { error } = await sb()
    .storage.from("covers")
    .upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false });
  if (error) throw serviceError("upload_failed", error.message);
  return sb().storage.from("covers").getPublicUrl(path).data.publicUrl;
}
