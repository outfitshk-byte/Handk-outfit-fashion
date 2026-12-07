import { productService } from "@/services/product.service";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { stockStatus } from "@/mock/products";
import { stockRows, totalStock } from "@/lib/variants";
import { COLLECTIONS, upsertCloudDoc } from "@/lib/firebase/cloud";

function pushProductById(id) {
  const product = useDataStore.getState().products.find((item) => item.id === id);
  if (!product) return;
  void upsertCloudDoc(COLLECTIONS.products, product.id, product).catch((error) =>
    console.error("stock sync", error)
  );
}

export const inventoryService = {
  list({ query = "", categoryId = "all", status = "all" } = {}) {
    return productService
      .list({ query, categoryId, status: "all" })
      .map((p) => ({ ...p, stockStatus: stockStatus(p) }))
      .filter((p) => (status === "all" ? true : p.stockStatus === status));
  },

  adjust(id, stock, reason) {
    const current = productService.get(id);
    if (!current) return null;
    const nextStock = Math.max(0, Number(stock) || 0);
    const rows = stockRows(current);
    if (rows.length === 1) {
      useDataStore.getState().setVariantStock(id, [{ ...rows[0], stock: nextStock }]);
    } else {
      useDataStore.getState().adjustStock(id, nextStock);
    }
    pushProductById(id);
    const user = useAuthStore.getState().user;
    useDataStore.getState().logActivity({
      userId: user?.id,
      action: "stock_changed",
      description: `Stock for ${current.name} changed from ${current.stock} to ${nextStock}. ${reason}`,
    });
    return productService.get(id);
  },

  adjustVariants(id, rows, reason) {
    const current = productService.get(id);
    if (!current) return null;
    useDataStore.getState().setVariantStock(id, rows);
    pushProductById(id);
    const nextStock = totalStock(rows);
    const user = useAuthStore.getState().user;
    useDataStore.getState().logActivity({
      userId: user?.id,
      action: "stock_changed",
      description: `Stock for ${current.name} changed from ${current.stock} to ${nextStock}. ${reason}`,
    });
    return productService.get(id);
  },

  valuation() {
    return useDataStore.getState().products.reduce(
      (sum, p) => sum + p.costPrice * p.stock,
      0
    );
  },

  retailValuation() {
    return useDataStore.getState().products.reduce(
      (sum, p) => sum + p.salePrice * p.stock,
      0
    );
  },
};
