import { uniqueId } from "@/lib/utils";
import { useAuthStore } from "@/store/auth.store";
import { useCartStore } from "@/store/cart.store";
import { useDataStore } from "@/store/data.store";
import { stockStatus } from "@/mock/products";
import { COLLECTIONS, deleteCloudDoc, upsertCloudDoc } from "@/lib/firebase/cloud";
import { normalizeBarcode } from "@/lib/barcode";

function pushProduct(product) {
  useDataStore.getState().upsertProduct(product);
  void upsertCloudDoc(COLLECTIONS.products, product.id, product).catch((error) =>
    console.error("product sync", error)
  );
  return product;
}

function shapeProduct(payload) {
  return {
    ...payload,
    barcode: normalizeBarcode(payload.barcode),
    articleNumber: String(payload.articleNumber || "").trim(),
  };
}

export const productService = {
  list({ query = "", categoryId = "all", status = "all" } = {}) {
    let items = useDataStore.getState().products;
    if (categoryId !== "all") items = items.filter((p) => p.categoryId === categoryId);
    if (status !== "all") items = items.filter((p) => p.status === status);
    if (query) {
      const q = query.toLowerCase();
      items = items.filter((p) =>
        [p.name, p.articleNumber, p.barcode, p.color, p.size, p.brand, ...(p.colors ?? []), ...(p.sizes ?? [])]
          .join(" ")
          .toLowerCase()
          .includes(q)
      );
    }
    return items;
  },

  get(id) {
    return useDataStore.getState().products.find((p) => p.id === id) ?? null;
  },

  findByArticle(query) {
    return useDataStore.getState().getProductByArticle(query);
  },

  search(query) {
    return useDataStore.getState().searchProducts(query);
  },

  categories() {
    return useDataStore.getState().categories;
  },

  create(payload) {
    const shaped = shapeProduct(payload);
    const product = {
      ...shaped,
      id: uniqueId("prd"),
      image: shaped.image ?? null,
      updatedAt: new Date().toISOString(),
    };
    pushProduct(product);
    const user = useAuthStore.getState().user;
    useDataStore.getState().logActivity({
      userId: user?.id,
      action: "product_created",
      description: `Created product ${product.name} (${product.articleNumber}).`,
    });
    return product;
  },

  update(id, payload) {
    const current = this.get(id);
    if (!current) return null;
    const shaped = shapeProduct({ ...current, ...payload });
    const next = { ...current, ...shaped, id, updatedAt: new Date().toISOString() };
    pushProduct(next);
    useCartStore.getState().syncCatalogPrices(useDataStore.getState().products);
    const user = useAuthStore.getState().user;
    const priceChanged = payload.salePrice !== undefined && payload.salePrice !== current.salePrice;
    useDataStore.getState().logActivity({
      userId: user?.id,
      action: priceChanged ? "price_changed" : "product_edited",
      description: priceChanged
        ? `Sale price of ${next.name} updated to ${next.salePrice}.`
        : `Updated product ${next.name}.`,
    });
    return next;
  },

  async remove(id) {
    const current = this.get(id);
    if (!current) return { ok: false, error: "notFound" };
    useDataStore.getState().removeProduct(id);
    const cart = useCartStore.getState();
    (cart.items || [])
      .filter((item) => item.productId === id)
      .forEach((item) => cart.removeItem(item.id));
    const user = useAuthStore.getState().user;
    useDataStore.getState().logActivity({
      userId: user?.id,
      action: "product_deleted",
      description: `Deleted product ${current.name} (${current.articleNumber}).`,
    });
    try {
      await deleteCloudDoc(COLLECTIONS.products, id);
      return { ok: true };
    } catch (error) {
      console.error("product delete", error);
      return { ok: false, error: "network" };
    }
  },

  withStatus(product) {
    return { ...product, stockStatus: stockStatus(product) };
  },

  variants(product) {
    if (!product) return [];
    return this.list().filter((item) => item.name === product.name);
  },
};
