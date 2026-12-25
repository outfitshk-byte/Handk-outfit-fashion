"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { APP_CONFIG } from "@/config/app";
import { uniqueId } from "@/lib/utils";
import { maxDiscountPercent } from "@/lib/permissions";
import { variantKey } from "@/lib/variants";
import { colorImage } from "@/lib/product-media";

function emptyDiscount() {
  return { type: "fixed", value: 0 };
}

export const useCartStore = create(
  persist(
    (set, get) => ({
      items: [],
      orderDiscount: emptyDiscount(),
      paymentMethod: "cash",
      cashReceived: "",
      billTotal: "",
      salesmanId: "",
      held: [],
      lastCompletedSaleId: null,
      hydrated: false,
      setHydrated: (hydrated) => set({ hydrated }),

      addProduct: (product, role, pick) => {
        const color = pick?.color ?? product.color;
        const size = pick?.size ?? product.size;
        const existing = get().items.find(
          (item) =>
            item.productId === product.id &&
            variantKey(item.color, item.size) === variantKey(color, size)
        );
        if (existing) {
          if (!existing.priceOverridden) {
            set((state) => ({
              items: state.items.map((item) =>
                item.id === existing.id
                  ? {
                      ...item,
                      name: product.name,
                      articleNumber: product.articleNumber,
                      originalPrice: product.salePrice,
                      unitPrice: product.salePrice,
                      costPrice: product.costPrice,
                    }
                  : item
              ),
            }));
          }
          get().setQuantity(existing.id, existing.quantity + 1);
          return;
        }
        const item = {
          id: uniqueId("line"),
          productId: product.id,
          name: product.name,
          articleNumber: product.articleNumber,
          color,
          size,
          originalPrice: product.salePrice,
          unitPrice: product.salePrice,
          costPrice: product.costPrice,
          quantity: 1,
          discount: emptyDiscount(),
          stock: pick?.stock ?? product.stock,
          image: pick?.image || colorImage(product, color) || "",
          priceOverridden: false,
        };
        void role;
        set((state) => ({ items: [...state.items, item] }));
      },

      setQuantity: (lineId, quantity) => {
        const qty = Math.max(1, Number(quantity) || 1);
        set((state) => ({
          items: state.items.map((i) => (i.id === lineId ? { ...i, quantity: qty } : i)),
        }));
      },

      setUnitPrice: (lineId, unitPrice) => {
        const nextPrice = Math.max(0, Number(unitPrice) || 0);
        set((state) => ({
          items: state.items.map((i) =>
            i.id === lineId
              ? {
                  ...i,
                  unitPrice: nextPrice,
                  priceOverridden: nextPrice !== (Number(i.originalPrice) || 0),
                }
              : i
          ),
        }));
      },

      syncCatalogPrices: (products) => {
        const catalog = Array.isArray(products) ? products : [];
        set((state) => ({
          items: state.items.map((item) => {
            const product = catalog.find((row) => row.id === item.productId);
            if (!product) return item;
            const livePrice = Math.max(0, Number(product.salePrice) || 0);
            return {
              ...item,
              name: product.name,
              articleNumber: product.articleNumber,
              originalPrice: livePrice,
              costPrice: product.costPrice,
              unitPrice: item.priceOverridden ? item.unitPrice : livePrice,
            };
          }),
        }));
      },

      setLineDiscount: (lineId, discount, role) => {
        const max = maxDiscountPercent(role);
        const next = { ...discount };
        if (next.type === "percent") {
          next.value = Math.min(max, Math.max(0, Number(next.value) || 0));
        }
        set((state) => ({
          items: state.items.map((i) => (i.id === lineId ? { ...i, discount: next } : i)),
        }));
      },

      removeItem: (lineId) => {
        set((state) => {
          const items = state.items.filter((i) => i.id !== lineId);
          if (items.length) return { items };
          return { items, billTotal: "", cashReceived: "" };
        });
      },

      setOrderDiscount: (orderDiscount) => set({ orderDiscount }),
      setPaymentMethod: (paymentMethod) => set({ paymentMethod }),
      setCashReceived: (cashReceived) => set({ cashReceived }),
      setBillTotal: (billTotal) => set({ billTotal }),
      setSalesmanId: (salesmanId) => set({ salesmanId }),

      clearCart: () =>
        set({
          items: [],
          orderDiscount: emptyDiscount(),
          cashReceived: "",
          billTotal: "",
          paymentMethod: "cash",
        }),

      holdCurrent: () => {
        const { items, orderDiscount, paymentMethod, salesmanId } = get();
        if (!items.length) return;
        const ticket = {
          id: uniqueId("hold"),
          createdAt: new Date().toISOString(),
          items,
          orderDiscount,
          paymentMethod,
          salesmanId,
        };
        set((state) => ({
          held: [ticket, ...state.held],
          items: [],
          orderDiscount: emptyDiscount(),
          cashReceived: "",
          billTotal: "",
        }));
      },

      restoreHeld: (id) => {
        const ticket = get().held.find((h) => h.id === id);
        if (!ticket) return;
        set((state) => ({
          items: ticket.items,
          orderDiscount: ticket.orderDiscount,
          paymentMethod: ticket.paymentMethod,
          salesmanId: ticket.salesmanId,
          held: state.held.filter((h) => h.id !== id),
        }));
      },

      setLastCompleted: (lastCompletedSaleId) => set({ lastCompletedSaleId }),
    }),
    {
      name: `${APP_CONFIG.storagePrefix}-cart`,
      version: 2,
      skipHydration: true,
      partialize: (state) => ({
        items: state.items,
        orderDiscount: state.orderDiscount,
        paymentMethod: state.paymentMethod,
        cashReceived: state.cashReceived,
        billTotal: state.billTotal,
        salesmanId: state.salesmanId,
        held: state.held,
      }),
      migrate: () => ({
        items: [],
        orderDiscount: emptyDiscount(),
        paymentMethod: "cash",
        cashReceived: "",
        billTotal: "",
        salesmanId: "",
        held: [],
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    }
  )
);
