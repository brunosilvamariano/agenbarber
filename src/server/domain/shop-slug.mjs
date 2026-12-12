export function shopSlug(name) {
  return (
    name
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80)
      .replace(/-$/g, "") || "barbearia"
  );
}

export async function availableShopSlug(db, name) {
  const base = shopSlug(name);
  let slug = base,
    suffix = 2;
  while (await db.prepare("SELECT id FROM shops WHERE slug=?").get(slug))
    slug = `${base}-${suffix++}`;
  return slug;
}
