import type { Logo } from "./invoice.ts";

export const LOGO_TYPES = "image/png,image/jpeg,image/webp";
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_DIMENSION = 4096;
const NORMALIZED_DIMENSION = 1024;

function sniffImage(bytes: Uint8Array) {
  const is = (offset: number, signature: number[]) =>
    signature.every((byte, index) => byte === bytes[offset + index]);
  if (is(0, [137, 80, 78, 71, 13, 10, 26, 10])) return "image/png";
  if (is(0, [255, 216, 255])) return "image/jpeg";
  if (is(0, [82, 73, 70, 70]) && is(8, [87, 69, 66, 80])) return "image/webp";
  return "";
}

export async function normalizeLogo(file: File): Promise<Logo> {
  if (!file.size || file.size > MAX_BYTES) throw new Error("Choose an image of up to 2 MB.");
  const mime = sniffImage(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (!mime || (file.type && file.type !== mime)) throw new Error("Choose a PNG, JPEG or WebP image.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error("This image could not be decoded. Try another file.");
    }
    const { naturalWidth, naturalHeight } = image;
    if (!naturalWidth || !naturalHeight || Math.max(naturalWidth, naturalHeight) > MAX_DIMENSION) {
      throw new Error("Image width and height must each be 4,096 pixels or less.");
    }
    const scale = Math.min(1, NORMALIZED_DIMENSION / Math.max(naturalWidth, naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser could not process the logo.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { dataUrl: canvas.toDataURL("image/png"), width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}
