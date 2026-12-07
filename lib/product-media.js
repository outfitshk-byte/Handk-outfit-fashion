const FALLBACK = "/products/jacket.jpg";

const CATEGORY_GALLERY = {
  cat_shirts: ["/products/shirt.jpg", "/products/shirt-blue.jpg", "/products/shirt-rack.jpg"],
  cat_tees: ["/products/hoodie.jpg", "/products/gilet.jpg", "/products/jacket.jpg"],
  cat_hoodies: ["/products/hoodie.jpg", "/products/jacket.jpg", "/products/gilet.jpg"],
  cat_denim: ["/products/trousers.jpg", "/products/denim.jpg"],
  cat_trousers: ["/products/trousers.jpg", "/products/denim.jpg", "/products/belt.jpg"],
  cat_jackets: ["/products/jacket.jpg", "/products/gilet.jpg", "/products/hoodie.jpg"],
  cat_traditional: ["/products/scarf.jpg", "/products/traditional.jpg", "/products/kurta.jpg"],
  cat_footwear: ["/products/footwear.jpg", "/products/belt.jpg"],
  cat_caps: ["/products/cap.jpg", "/products/scarf.jpg"],
  cat_accessories: ["/products/scarf.jpg", "/products/belt.jpg", "/products/watch.jpg"],
};

const NAME_GALLERY = {
  "Crown Wool Overcoat": ["/products/jacket.jpg", "/products/gilet.jpg"],
  "Quilted Puffer Jacket": ["/products/jacket.jpg", "/products/gilet.jpg", "/products/hoodie.jpg"],
  "Heavy Fleece Pullover": ["/products/hoodie.jpg", "/products/gilet.jpg"],
  "Cable Knit Sweater": ["/products/hoodie.jpg", "/products/gilet.jpg"],
  "Royal Fleece Hoodie": ["/products/hoodie.jpg", "/products/jacket.jpg"],
  "Zip Fleece Hoodie": ["/products/hoodie.jpg", "/products/jacket.jpg"],
  "Wool Dress Trouser": ["/products/trousers.jpg", "/products/denim.jpg"],
  "Corduroy Trouser": ["/products/trousers.jpg", "/products/denim.jpg"],
  "Tailored Wool Chino": ["/products/trousers.jpg", "/products/belt.jpg"],
  "Fleece Lined Cargo": ["/products/trousers.jpg", "/products/denim.jpg"],
  "Heritage Bomber Jacket": ["/products/jacket.jpg", "/products/hoodie.jpg"],
  "Wool Blend Shacket": ["/products/jacket.jpg", "/products/shirt.jpg"],
  "Pashmina Shawl": ["/products/scarf.jpg", "/products/traditional.jpg"],
  "Wool Waistcoat": ["/products/traditional.jpg", "/products/gilet.jpg", "/products/kurta.jpg"],
  "Thermal Inner Set": ["/products/shirt.jpg", "/products/tee-white.jpg"],
  "Leather Winter Boot": ["/products/footwear.jpg", "/products/belt.jpg"],
  "Suede Chelsea Boot": ["/products/footwear.jpg", "/products/belt.jpg"],
  "Wool Beanie": ["/products/cap.jpg", "/products/scarf.jpg"],
  "Crown Knit Cap": ["/products/cap.jpg", "/products/scarf.jpg"],
  "Leather Gloves": ["/products/belt.jpg", "/products/watch.jpg"],
  "Wool Muffler": ["/products/scarf.jpg", "/products/cap.jpg"],
  "Cashmere Scarf": ["/products/scarf.jpg", "/products/traditional.jpg"],
  "Turtleneck Sweater": ["/products/hoodie.jpg", "/products/gilet.jpg"],
  "Flannel Check Shirt": ["/products/shirt.jpg", "/products/shirt-blue.jpg", "/products/shirt-rack.jpg"],
  "Quilted Gilet": ["/products/gilet.jpg", "/products/jacket.jpg", "/products/hoodie.jpg"],
  "Pleated Wool Trouser": ["/products/trousers.jpg", "/products/gilet.jpg"],
};

const COLOR_HEX = {
  White: "#f4efe6",
  "Sky Blue": "#7eb6d4",
  Black: "#161616",
  "Off White": "#efe8d8",
  Olive: "#5c6b3a",
  Charcoal: "#3a3a3a",
  Burgundy: "#7a1f32",
  Navy: "#1c3558",
  Indigo: "#2c4a7a",
  "Washed Black": "#2a2a2e",
  Khaki: "#c4b07a",
  Camel: "#c49a6c",
  Ivory: "#f3ead8",
  Maroon: "#6e1c2c",
  Grey: "#8a8a8a",
  Brown: "#6b4a32",
  Tan: "#c08a54",
  "Brown Tweed": "#6b4f3a",
  Cognac: "#8a4b2a",
  Natural: "#d8c9a8",
  Sand: "#d4c4a0",
};

function unique(list) {
  return [...new Set(list.filter(Boolean))];
}

export function colorImage(product, color) {
  const wanted = String(color || "").trim().toLowerCase();
  if (!product || !wanted) return "";
  const row = (product.colorImages ?? []).find(
    (item) => String(item.color || "").trim().toLowerCase() === wanted && item.image
  );
  return row?.image || "";
}

export function hasColorImages(product) {
  return (product?.colorImages ?? []).some((item) => item.image);
}

export function lineImage(item, product) {
  if (item?.image) return item.image;
  if (!product || !item?.color) return product ? productImage(product) : "";
  const exact = colorImage(product, item.color);
  if (exact) return exact;
  if (hasColorImages(product)) return "";
  return productImage(product);
}

export function galleryFor(product, color) {
  const exact = colorImage(product, color);
  if (exact) return [exact];
  if (color && hasColorImages(product)) return [];
  return productGallery(product);
}

export function productGallery(product) {
  if (!product) return [FALLBACK];
  const colorPhotos = (product.colorImages ?? []).map((item) => item.image).filter(Boolean);
  if (colorPhotos.length) return unique(colorPhotos);
  const uploaded = unique([...(product.images ?? []), product.image]);
  if (uploaded.length) return uploaded;
  const named = NAME_GALLERY[product.name] ?? [];
  const category = CATEGORY_GALLERY[product.categoryId] ?? [];
  return unique([product.image, ...named, ...category, FALLBACK]).slice(0, 4);
}

export function isUploadedImage(src) {
  return typeof src === "string" && (src.startsWith("data:") || src.startsWith("blob:"));
}

export function productImage(product) {
  return productGallery(product)[0] ?? FALLBACK;
}

export function colorHex(color) {
  return COLOR_HEX[color] ?? "#8a8174";
}

export function variantColors(variants) {
  return unique(variants.map((item) => item.color));
}

export function variantSizes(variants, color) {
  const scoped = color ? variants.filter((item) => item.color === color) : variants;
  const sizes = unique(scoped.map((item) => item.size));
  return sizes.length ? sizes : unique(variants.map((item) => item.size));
}

export function pickVariant(variants, { color, size } = {}) {
  if (!variants.length) return null;
  return (
    variants.find((item) => item.color === color && item.size === size) ||
    variants.find((item) => item.color === color) ||
    variants.find((item) => item.size === size) ||
    variants[0]
  );
}

export function relatedStyles(product, all, limit = 4) {
  if (!product) return [];
  const seen = new Set([product.name]);
  const sameCategory = [];
  const others = [];
  for (const item of all) {
    if (seen.has(item.name)) continue;
    seen.add(item.name);
    if (item.categoryId === product.categoryId) sameCategory.push(item);
    else others.push(item);
  }
  return [...sameCategory, ...others].slice(0, limit);
}
