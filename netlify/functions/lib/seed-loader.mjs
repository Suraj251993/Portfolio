// Loads an original cover for the one-off import of the five initial books.
// The build copies content/books-seed/covers/ to /books-seed/ on the site.
export const seedCoverLoader = (req) => async (file) => {
  if (!/^[a-z0-9-]+\.(jpg|png|webp)$/.test(file)) throw new Error(`Bad seed file name: ${file}`);
  const res = await fetch(new URL(`/books-seed/${file}`, req.url));
  if (!res.ok) throw new Error(`Seed cover ${file}: HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
};
