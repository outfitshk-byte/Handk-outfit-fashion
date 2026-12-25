"use client";

import {
  COLLECTIONS,
  getCloudDoc,
  listCloudCollection,
  subscribeCloudCollection,
  subscribeCloudDoc,
  upsertCloudBatch,
  upsertCloudDoc,
} from "@/lib/firebase/cloud";
import { CATEGORIES } from "@/mock/categories";
import { salesService } from "@/services/sales.service";
import { useCartStore } from "@/store/cart.store";
import { useDataStore } from "@/store/data.store";
import { useSettingsStore } from "@/store/settings.store";
import { useSyncStore } from "@/store/sync.store";

let started = false;
let unsubscribers = [];
let dedupeTimer = null;

/** Higher score = more complete return data (prefer local mid-write over stale cloud). */
function returnFreshnessScore(sale) {
  const returns = Array.isArray(sale?.returns)
    ? sale.returns
    : sale?.returns && typeof sale.returns === "object"
      ? Object.values(sale.returns)
      : [];
  const returnRows = returns.length;
  const returnItemRows = returns.reduce((sum, entry) => {
    const items = Array.isArray(entry?.items)
      ? entry.items
      : entry?.items && typeof entry.items === "object"
        ? Object.values(entry.items)
        : [];
    return sum + items.length;
  }, 0);
  const returnQty = returns.reduce((sum, entry) => {
    const items = Array.isArray(entry?.items)
      ? entry.items
      : entry?.items && typeof entry.items === "object"
        ? Object.values(entry.items)
        : [];
    return sum + items.reduce((qty, item) => qty + (Number(item?.quantity) || 0), 0);
  }, 0);
  const itemReturnedQty = (sale?.items ?? []).reduce(
    (sum, item) => sum + (Number(item?.returnedQty) || 0),
    0
  );
  const statusBoost =
    sale?.status === "returned" ? 50 : sale?.status === "partially_returned" ? 25 : 0;
  return returnRows * 1000 + returnItemRows * 100 + returnQty * 10 + itemReturnedQty + statusBoost;
}

/** Fast equality so identical cloud snapshots do not rewrite Zustand / localStorage. */
function rowsUnchanged(prev, next, { scoreFn, fingerprint } = {}) {
  if (prev === next) return true;
  if (!Array.isArray(prev) || !Array.isArray(next) || prev.length !== next.length) return false;
  for (let i = 0; i < next.length; i += 1) {
    const a = prev[i];
    const b = next[i];
    if (!a || !b || a.id !== b.id) return false;
    if ((a.updatedAt || a.createdAt || "") !== (b.updatedAt || b.createdAt || "")) return false;
    if (a.status !== b.status) return false;
    if (fingerprint && fingerprint(a) !== fingerprint(b)) return false;
    if (scoreFn && scoreFn(a) !== scoreFn(b)) return false;
  }
  return true;
}

function productFingerprint(product) {
  return `${product?.stock ?? ""}:${product?.salePrice ?? ""}:${product?.costPrice ?? ""}:${product?.name ?? ""}`;
}

function stop() {
  for (const unsub of unsubscribers) {
    try {
      unsub();
    } catch {
      // ignore
    }
  }
  unsubscribers = [];
  started = false;
  if (dedupeTimer) {
    clearTimeout(dedupeTimer);
    dedupeTimer = null;
  }
  useSyncStore.getState().setBootstrapped(false);
}

async function pushLocalIfCloudEmpty() {
  const local = useDataStore.getState();
  const [cloudProducts, cloudSales, cloudCategories] = await Promise.all([
    listCloudCollection(COLLECTIONS.products),
    listCloudCollection(COLLECTIONS.sales),
    listCloudCollection(COLLECTIONS.categories),
  ]);

  if (!cloudCategories.length) {
    const seed = local.categories.length ? local.categories : CATEGORIES;
    await upsertCloudBatch(COLLECTIONS.categories, seed);
  }
  if (!cloudProducts.length && local.products.length) {
    await upsertCloudBatch(COLLECTIONS.products, local.products);
  }
  if (!cloudSales.length && local.sales.length) {
    await upsertCloudBatch(COLLECTIONS.sales, local.sales);
  }

  const settings = useSettingsStore.getState().settings;
  await upsertCloudDoc(COLLECTIONS.settings, "app", settings);
}

export const cloudSyncService = {
  async start() {
    if (started || typeof window === "undefined") return stop;
    started = true;

    const onOnline = () => useSyncStore.getState().setOnline(true);
    const onOffline = () => useSyncStore.getState().setOnline(false);
    useSyncStore.getState().setOnline(navigator.onLine);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    unsubscribers.push(() => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    });

    try {
      await pushLocalIfCloudEmpty();
    } catch (error) {
      console.warn("offline bootstrap deferred", error?.message || error);
    }

    unsubscribers.push(
      subscribeCloudCollection(
        COLLECTIONS.products,
        (rows) => {
          const prev = useDataStore.getState().products;
          if (rowsUnchanged(prev, rows, { fingerprint: productFingerprint })) return;
          useDataStore.getState().setProducts(rows);
          useCartStore.getState().syncCatalogPrices(rows);
        },
        (error) => console.error("products sync", error)
      )
    );
    unsubscribers.push(
      subscribeCloudCollection(
        COLLECTIONS.sales,
        (rows) => {
          const local = useDataStore.getState().sales;
          const localById = new Map((local ?? []).map((sale) => [sale.id, sale]));
          // Keep a fresher local return if a stale cloud snapshot arrives mid-write.
          const merged = (rows ?? []).map((remote) => {
            const loc = localById.get(remote.id);
            if (!loc) return remote;
            if (returnFreshnessScore(loc) > returnFreshnessScore(remote)) return loc;
            return remote;
          });
          const sorted = [...merged]
            .sort(
              (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
            )
            // Drop embedded product photos from sale lines — they only bloat memory/UI.
            .map((sale) => ({
              ...sale,
              items: (sale.items || []).map((item) =>
                item?.image ? { ...item, image: "" } : item
              ),
            }));
          if (rowsUnchanged(local, sorted, { scoreFn: returnFreshnessScore })) return;
          useDataStore.getState().setSales(sorted);
          // Debounced cleanup of double-click burst duplicates (last ~3 hours).
          if (dedupeTimer) clearTimeout(dedupeTimer);
          dedupeTimer = setTimeout(() => {
            dedupeTimer = null;
            void salesService.dedupeRecentBursts().catch((error) =>
              console.error("sales dedupe", error)
            );
          }, 800);
        },
        (error) => console.error("sales sync", error)
      )
    );
    unsubscribers.push(
      subscribeCloudCollection(
        COLLECTIONS.categories,
        (rows) => {
          const next = rows.length ? rows : CATEGORIES;
          const prev = useDataStore.getState().categories;
          if (rowsUnchanged(prev, next)) return;
          useDataStore.getState().setCategories(next);
        },
        (error) => console.error("categories sync", error)
      )
    );
    unsubscribers.push(
      subscribeCloudDoc(
        COLLECTIONS.settings,
        "app",
        (data) => {
          if (!data) return;
          const { id: _id, ...settings } = data;
          useSettingsStore.getState().replaceSettings(settings);
        },
        (error) => console.error("settings sync", error)
      )
    );

    useSyncStore.getState().setBootstrapped(true);
    return stop;
  },

  stop,

  async saveProduct(product) {
    useDataStore.getState().upsertProduct(product);
    useCartStore.getState().syncCatalogPrices(useDataStore.getState().products);
    await upsertCloudDoc(COLLECTIONS.products, product.id, product);
    return product;
  },

  async saveCategory(category) {
    useDataStore.getState().upsertCategory(category);
    await upsertCloudDoc(COLLECTIONS.categories, category.id, category);
    return category;
  },

  async removeProduct(id) {
    useDataStore.getState().removeProduct(id);
    const { deleteCloudDoc } = await import("@/lib/firebase/cloud");
    await deleteCloudDoc(COLLECTIONS.products, id);
  },

  async saveSale(sale) {
    useDataStore.getState().addSale(sale);
    await upsertCloudDoc(COLLECTIONS.sales, sale.id, sale);
    return sale;
  },

  async updateSale(id, patch) {
    useDataStore.getState().updateSale(id, patch);
    const sale = useDataStore.getState().sales.find((item) => item.id === id);
    if (sale) await upsertCloudDoc(COLLECTIONS.sales, id, sale);
    return sale;
  },

  async saveSettings(patch) {
    useSettingsStore.getState().updateSettings(patch);
    const settings = useSettingsStore.getState().settings;
    await upsertCloudDoc(COLLECTIONS.settings, "app", settings);
    return settings;
  },
};
