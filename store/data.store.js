"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { APP_CONFIG } from "@/config/app";
import { PRODUCTS } from "@/mock/products";
import { CATEGORIES } from "@/mock/categories";
import { USERS } from "@/mock/users";
import { SALES } from "@/mock/sales";
import { ACTIVITY, NOTIFICATIONS } from "@/mock/activity";
import { uniqueId } from "@/lib/utils";
import { applyBillTotal, cartTotals } from "@/lib/calculations";
import { applySaleStock, withVariantStock } from "@/lib/variants";
import { roundMoney } from "@/lib/currency";
import { barcodeCandidates, normalizeBarcode } from "@/lib/barcode";
import {
  remainingQty,
  saleNetTotal,
  saleOriginalTotal,
  saleRefundedTotal,
  saleRemainingProfit,
} from "@/lib/sales";

function migrateUsers(users) {
  return clone(users ?? []).map((user) => ({
    ...user,
    status: user.status || "active",
    createdAt: user.createdAt || new Date().toISOString(),
    lastActiveAt: user.lastActiveAt || null,
  }));
}

function migrateSales(sales) {
  return clone(sales ?? []).map((sale) => {
    const returns = Array.isArray(sale.returns)
      ? sale.returns
      : sale.returns && typeof sale.returns === "object"
        ? Object.values(sale.returns)
        : [];
    return {
      ...sale,
      items: (sale.items ?? []).map((item) => ({
        ...item,
        originalPrice: item.originalPrice ?? item.unitPrice,
        returnedQty: item.returnedQty ?? 0,
      })),
      returns: returns.map((entry) => ({
        ...entry,
        items: Array.isArray(entry?.items)
          ? entry.items
          : entry?.items && typeof entry.items === "object"
            ? Object.values(entry.items)
            : [],
      })),
    };
  });
}

function clone(data) {
  return JSON.parse(JSON.stringify(data));
}

/** Batch rapid Zustand persist writes so large sales dumps do not freeze the UI. */
function createDebouncedLocalStorage(delayMs = 400) {
  let timer = null;
  let pending = null;
  const flush = () => {
    timer = null;
    if (!pending || typeof window === "undefined") return;
    const { name, value } = pending;
    pending = null;
    window.localStorage.setItem(name, value);
  };
  if (typeof window !== "undefined") {
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
  }
  return {
    getItem: (name) => (typeof window === "undefined" ? null : window.localStorage.getItem(name)),
    setItem: (name, value) => {
      if (typeof window === "undefined") return;
      pending = { name, value };
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, delayMs);
    },
    removeItem: (name) => {
      if (typeof window === "undefined") return;
      pending = null;
      if (timer) clearTimeout(timer);
      window.localStorage.removeItem(name);
    },
  };
}

function seedData(persisted) {
  const source = persisted && typeof persisted === "object" ? persisted : {};
  const keep = (key, fallback) =>
    Array.isArray(source[key]) && source[key].length ? source[key] : clone(fallback);
  return {
    products: keep("products", PRODUCTS),
    categories: keep("categories", CATEGORIES),
    users: keep("users", USERS),
    sales: Array.isArray(source.sales) ? source.sales : clone(SALES),
    activity: keep("activity", ACTIVITY),
    notifications: keep("notifications", NOTIFICATIONS),
  };
}

/** Keep localStorage lean — data:image blobs freeze the UI on every persist. */
const PERSIST_SALES_CAP = 400;

function stripDataImage(value) {
  return typeof value === "string" && value.startsWith("data:") ? "" : value || "";
}

function slimProductsForPersist(products) {
  return (products || []).map((product) => {
    if (!product || typeof product !== "object") return product;
    const next = { ...product, image: stripDataImage(product.image) };
    if (Array.isArray(product.variants)) {
      next.variants = product.variants.map((variant) =>
        variant && typeof variant === "object"
          ? { ...variant, image: stripDataImage(variant.image) }
          : variant
      );
    }
    if (Array.isArray(product.colors)) {
      next.colors = product.colors.map((color) =>
        color && typeof color === "object" ? { ...color, image: stripDataImage(color.image) } : color
      );
    }
    return next;
  });
}

function slimSalesForPersist(sales) {
  return (sales || []).slice(0, PERSIST_SALES_CAP).map((sale) => ({
    ...sale,
    items: (sale.items || []).map((item) => ({
      ...item,
      image: "",
    })),
  }));
}

export const useDataStore = create(
  persist(
    (set, get) => ({
      ...seedData(null),
      hydrated: false,
      setHydrated: (hydrated) => set({ hydrated }),

      logActivity: (entry) => {
        const item = {
          id: uniqueId("act"),
          createdAt: new Date().toISOString(),
          ip: "192.168.1.22",
          device: "POS Terminal · Chrome",
          ...entry,
        };
        set((state) => ({ activity: [item, ...state.activity].slice(0, 300) }));
        return item;
      },

      upsertProduct: (product) => {
        set((state) => {
          const exists = state.products.some((p) => p.id === product.id);
          const next = exists
            ? state.products.map((p) => (p.id === product.id ? { ...p, ...product } : p))
            : [{ ...product }, ...state.products];
          return { products: next };
        });
      },

      removeProduct: (id) => {
        set((state) => ({ products: state.products.filter((p) => p.id !== id) }));
      },

      adjustStock: (id, stock) => {
        set((state) => ({
          products: state.products.map((p) =>
            p.id === id ? { ...p, stock, updatedAt: new Date().toISOString() } : p
          ),
        }));
      },

      setVariantStock: (id, rows) => {
        set((state) => ({
          products: state.products.map((p) => (p.id === id ? withVariantStock(p, rows) : p)),
        }));
      },

      reduceStockForSale: (items) => {
        set((state) => ({
          products: state.products.map((p) => {
            const lines = items.filter((line) => line.productId === p.id);
            if (!lines.length) return p;
            return applySaleStock(p, lines, "reduce");
          }),
        }));
      },

      restoreStockForReturn: (items) => {
        set((state) => ({
          products: state.products.map((p) => {
            const lines = items.filter((line) => line.productId === p.id);
            if (!lines.length) return p;
            return applySaleStock(p, lines, "restore");
          }),
        }));
      },

      addSale: (sale) => {
        set((state) => ({ sales: [sale, ...state.sales] }));
      },

      updateSale: (id, patch) => {
        set((state) => ({
          sales: state.sales.map((sale) => {
            if (sale.id !== id) return sale;
            return typeof patch === "function" ? patch(sale) : { ...sale, ...patch };
          }),
        }));
      },

      removeSale: (id) => {
        set((state) => ({ sales: state.sales.filter((sale) => sale.id !== id) }));
      },

      migratePersisted: () => {
        set((state) => ({
          users: migrateUsers(state.users),
          sales: migrateSales(state.sales),
        }));
      },

      resetBusinessData: () => {
        set({ ...seedData(null) });
      },

      upsertUser: (user) => {
        set((state) => {
          const exists = state.users.some((u) => u.id === user.id);
          return {
            users: exists
              ? state.users.map((u) => (u.id === user.id ? { ...u, ...user } : u))
              : [{ ...user }, ...state.users],
          };
        });
      },

      setUsers: (users) => set({ users: Array.isArray(users) ? users : [] }),
      removeUser: (id) => {
        set((state) => ({ users: state.users.filter((u) => u.id !== id) }));
      },
      setProducts: (products) => set({ products: Array.isArray(products) ? products : [] }),
      setSales: (sales) => set({ sales: Array.isArray(sales) ? sales : [] }),
      setCategories: (categories) => set({ categories: Array.isArray(categories) ? categories : [] }),

      upsertCategory: (category) => {
        set((state) => {
          const exists = state.categories.some((c) => c.id === category.id);
          return {
            categories: exists
              ? state.categories.map((c) => (c.id === category.id ? { ...c, ...category } : c))
              : [...state.categories, { ...category }],
          };
        });
      },

      getProductByArticle: (query) => {
        const candidates = barcodeCandidates(query);
        if (!candidates.length) return null;
        const products = get().products;
        return (
          products.find((p) => {
            const article = normalizeBarcode(p.articleNumber);
            const barcode = normalizeBarcode(p.barcode);
            return candidates.some((c) => c === article || c === barcode);
          }) ?? null
        );
      },

      searchProducts: (query) => {
        const q = String(query || "").trim().toLowerCase();
        const products = get().products.filter((p) => p.status === "active");
        if (!q) return products;
        const needle = normalizeBarcode(q);
        return products.filter((p) => {
          const blob = [p.name, p.articleNumber, p.barcode, p.color, p.size, p.brand]
            .join(" ")
            .toLowerCase();
          if (blob.includes(q)) return true;
          if (!needle) return false;
          return (
            normalizeBarcode(p.articleNumber).includes(needle) ||
            normalizeBarcode(p.barcode).includes(needle) ||
            barcodeCandidates(p.barcode).some((c) => c === needle)
          );
        });
      },

      enrichSale: (sale) => {
        const users = get().users;
        const totals = applyBillTotal(
          cartTotals(sale.items, sale.orderDiscount, sale.taxPercent),
          sale.billTotal,
          sale.taxPercent
        );
        const originalTotal = saleOriginalTotal(sale.items);
        const refundedTotal = saleRefundedTotal(sale);
        const cashier = users.find((u) => u.id === sale.cashierId) ?? null;
        const salesman = users.find((u) => u.id === sale.salesmanId) ?? null;
        return {
          ...sale,
          ...totals,
          originalTotal,
          priceDifference: roundMoney(originalTotal - totals.taxable),
          refundedTotal,
          netTotal: saleNetTotal(sale, totals),
          remainingQuantity: (sale.items ?? []).reduce((sum, item) => sum + remainingQty(item), 0),
          profit: saleRemainingProfit(sale.items, sale),
          cashier: cashier || (sale.cashierName ? { id: sale.cashierId, name: sale.cashierName } : null),
          salesman:
            salesman ||
            (sale.salesmanName
              ? { id: sale.salesmanId, name: sale.salesmanName, code: sale.salesmanCode }
              : null),
        };
      },
    }),
    {
      name: `${APP_CONFIG.storagePrefix}-data`,
      version: 4,
      skipHydration: true,
      // Debounce localStorage writes — full sales/products dumps were freezing the UI.
      storage: createJSONStorage(() => createDebouncedLocalStorage(400)),
      partialize: (state) => ({
        products: slimProductsForPersist(state.products),
        categories: state.categories,
        users: state.users,
        sales: slimSalesForPersist(state.sales),
        activity: (state.activity || []).slice(0, 200),
        notifications: (state.notifications || []).slice(0, 100),
      }),
      migrate: (persisted) => {
        const seeded = seedData(persisted);
        return {
          ...seeded,
          products: slimProductsForPersist(seeded.products),
          sales: slimSalesForPersist(seeded.sales),
          activity: (seeded.activity || []).slice(0, 200),
          notifications: (seeded.notifications || []).slice(0, 100),
        };
      },
      onRehydrateStorage: () => (state) => {
        state?.migratePersisted?.();
        state?.setHydrated(true);
      },
    }
  )
);
