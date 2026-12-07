"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { APP_CONFIG } from "@/config/app";
import { uniqueId } from "@/lib/utils";

export const useUiStore = create(
  persist(
    (set, get) => ({
      locale: "en",
      sidebarCollapsed: false,
      sidebarMobileOpen: false,
      notifications: [],
      hydrated: false,
      setLocale: (locale) => set({ locale }),
      toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      setMobileOpen: (sidebarMobileOpen) => set({ sidebarMobileOpen }),
      setNotifications: (notifications) => set({ notifications }),
      addNotification: (notification) =>
        set({
          notifications: [
            {
              id: uniqueId("ntf"),
              createdAt: new Date().toISOString(),
              read: false,
              type: "info",
              ...notification,
            },
            ...get().notifications,
          ],
        }),
      markAllRead: () =>
        set({
          notifications: get().notifications.map((n) => ({ ...n, read: true })),
        }),
      markRead: (id) =>
        set({
          notifications: get().notifications.map((n) =>
            n.id === id ? { ...n, read: true } : n
          ),
        }),
      markUnread: (id) =>
        set({
          notifications: get().notifications.map((n) =>
            n.id === id ? { ...n, read: false } : n
          ),
        }),
      removeNotification: (id) =>
        set({
          notifications: get().notifications.filter((n) => n.id !== id),
        }),
      setHydrated: (hydrated) => set({ hydrated }),
    }),
    {
      name: `${APP_CONFIG.storagePrefix}-ui`,
      version: 2,
      skipHydration: true,
      partialize: (state) => ({
        locale: state.locale,
        sidebarCollapsed: state.sidebarCollapsed,
        notifications: state.notifications,
      }),
      migrate: (persisted) => ({
        locale: persisted?.locale || "en",
        sidebarCollapsed: Boolean(persisted?.sidebarCollapsed),
        notifications: Array.isArray(persisted?.notifications) ? persisted.notifications : [],
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    }
  )
);
