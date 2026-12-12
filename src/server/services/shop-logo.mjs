import sharp from "sharp";
import { createHash } from "node:crypto";
import { fail } from "../http/errors.mjs";

export const LOGO_REQUEST_LIMIT = 6 * 1024 * 1024;
/** @returns {Promise<Buffer|null>} */
export async function normalizeLogo(value) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > LOGO_REQUEST_LIMIT)
    fail(400, "Escolha uma imagem JPG, PNG ou WebP de até 4 MB.");
  const match =
    /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) fail(400, "Escolha uma imagem JPG, PNG ou WebP válida.");
  const input = Buffer.from(match[2], "base64");
  if (input.length > 4 * 1024 * 1024) fail(400, "A imagem deve ter até 4 MB.");
  try {
    const image = sharp(input, {
      limitInputPixels: 16_000_000,
      animated: false,
    });
    const metadata = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(metadata.format))
      throw new Error("format");
    return await image
      .rotate()
      .resize(512, 512, {
        fit: "contain",
        background: { r: 255, g: 255, b: 255, alpha: 0 },
      })
      .webp({ quality: 88 })
      .toBuffer();
  } catch {
    fail(
      400,
      "Não foi possível ler a imagem. Use JPG, PNG ou WebP com até 16 milhões de pixels.",
    );
  }
}
export async function storeLogo(db, shopId, image) {
  if (!image) {
    await db.prepare("DELETE FROM shop_logos WHERE shop_id=?").run(shopId);
    await db
      .prepare("UPDATE shops SET logo_version=NULL WHERE id=?")
      .run(shopId);
    return;
  }
  const version = createHash("sha256").update(image).digest("hex").slice(0, 20);
  await db
    .prepare(
      "INSERT INTO shop_logos(shop_id,image) VALUES(?,?) ON CONFLICT(shop_id) DO UPDATE SET image=excluded.image",
    )
    .run(shopId, image);
  await db
    .prepare("UPDATE shops SET logo_version=? WHERE id=?")
    .run(version, shopId);
}
export function logoUrl(shop) {
  return shop?.logo_version
    ? `/api/business/profile/logo?v=${shop.logo_version}`
    : null;
}
