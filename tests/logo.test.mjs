import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { normalizeLogo } from "../src/server/services/shop-logo.mjs";

test("logo é normalizada para 512 × 512 sem distorção e sem metadados pessoais", async () => {
  const input = await sharp({
    create: { width: 1200, height: 400, channels: 3, background: "#3659e3" },
  })
    .jpeg()
    .toBuffer();
  const result = await normalizeLogo(
    `data:image/jpeg;base64,${input.toString("base64")}`,
  );
  const metadata = await sharp(result).metadata();
  assert.equal(metadata.format, "webp");
  assert.equal(metadata.width, 512);
  assert.equal(metadata.height, 512);
  assert.equal(metadata.exif, undefined);
  const { data, info } = await sharp(result)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(data[3], 0, "margem transparente mantém a proporção original");
  assert.equal(data[(256 * info.width + 256) * info.channels + 3], 255);
});
test("upload rejeita conteúdo inválido, SVG e tamanho excedido", async () => {
  for (const input of [
    "logo.png",
    "data:image/svg+xml;base64,PHN2Zz4=",
    "data:image/png;base64,YXJxdWl2byBpbnZhbGlkbw==",
    `data:image/png;base64,${"A".repeat(6 * 1024 * 1024)}`,
  ]) {
    await assert.rejects(normalizeLogo(input), { status: 400 });
  }
  assert.equal(await normalizeLogo(null), null);
});
