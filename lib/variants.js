function clean(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

export function variantKey(color, size) {
  return `${clean(color).toLowerCase()}|${clean(size).toLowerCase()}`;
}

export function splitLabels(value, list) {
  if (Array.isArray(list) && list.length) {
    return uniqueLabels(list.map(clean));
  }
  return uniqueLabels(
    String(value || "")
      .split(",")
      .map(clean)
  );
}

export function uniqueLabels(items) {
  const seen = new Set();
  const next = [];
  for (const item of items) {
    const label = clean(item);
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    next.push(label);
  }
  return next;
}

export function stockRows(product) {
  if (!Array.isArray(product?.variants) || !product.variants.length) {
    const colors = splitLabels(product?.color, product?.colors);
    const sizes = splitLabels(product?.size, product?.sizes);
    if (colors.length === 1 && sizes.length === 1) {
      return [{ color: colors[0], size: sizes[0], stock: Math.max(0, Number(product?.stock) || 0) }];
    }
    return [];
  }
  return product.variants
    .map((row) => ({
      color: clean(row.color),
      size: clean(row.size),
      stock: Math.max(0, Number(row.stock) || 0),
    }))
    .filter((row) => row.color && row.size);
}

export function matrixFor(colors, sizes, previous = []) {
  const saved = new Map(previous.map((row) => [variantKey(row.color, row.size), Math.max(0, Number(row.stock) || 0)]));
  return uniqueLabels(colors).flatMap((color) =>
    uniqueLabels(sizes).map((size) => ({
      color,
      size,
      stock: saved.get(variantKey(color, size)) ?? 0,
    }))
  );
}

export function editableMatrix(product, colors, sizes) {
  const saved = Array.isArray(product?.variants) && product.variants.length ? stockRows(product) : [];
  if (saved.length) return matrixFor(colors, sizes, saved);
  const base = matrixFor(colors, sizes, []);
  const current = Math.max(0, Number(product?.stock) || 0);
  if (base.length === 1) base[0] = { ...base[0], stock: current };
  else if (base.length > 1 && current > 0) base[0] = { ...base[0], stock: current };
  return base;
}

export function totalStock(rows) {
  return (rows ?? []).reduce((sum, row) => sum + (Number(row.stock) || 0), 0);
}

export function groupedStock(rows, key) {
  const order = [];
  const totals = new Map();
  for (const row of rows ?? []) {
    const label = row[key];
    if (!totals.has(label)) order.push(label);
    totals.set(label, (totals.get(label) || 0) + (Number(row.stock) || 0));
  }
  return order.map((label) => ({ label, stock: totals.get(label) || 0 }));
}

export function findStock(rows, color, size) {
  return (rows ?? []).find((row) => variantKey(row.color, row.size) === variantKey(color, size)) ?? null;
}

export function withVariantStock(product, rows) {
  const next = (rows ?? []).map((row) => ({
    color: clean(row.color),
    size: clean(row.size),
    stock: Math.max(0, Number(row.stock) || 0),
  }));
  const colors = uniqueLabels(next.map((row) => row.color));
  const sizes = uniqueLabels(next.map((row) => row.size));
  return {
    ...product,
    variants: next,
    colors,
    sizes,
    color: colors.join(", "),
    size: sizes.join(", "),
    stock: totalStock(next),
    updatedAt: new Date().toISOString(),
  };
}

export function applySaleStock(product, lines, direction) {
  const qtyOf = (line) => Math.max(0, Number(line.quantity) || 0);
  const rows = stockRows(product);
  if (!rows.length) {
    const qty = (lines ?? []).reduce((sum, line) => sum + qtyOf(line), 0);
    const stock =
      direction === "reduce"
        ? Math.max(0, (Number(product.stock) || 0) - qty)
        : (Number(product.stock) || 0) + qty;
    return { ...product, stock, updatedAt: new Date().toISOString() };
  }
  const next = rows.map((row) => ({ ...row }));
  for (const line of lines ?? []) {
    let index = next.findIndex((row) => variantKey(row.color, row.size) === variantKey(line.color, line.size));
    if (index < 0 && next.length === 1) index = 0;
    if (index < 0) continue;
    const qty = qtyOf(line);
    next[index] = {
      ...next[index],
      stock: direction === "reduce" ? Math.max(0, next[index].stock - qty) : next[index].stock + qty,
    };
  }
  return withVariantStock(product, next);
}
