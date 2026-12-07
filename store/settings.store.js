"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { APP_CONFIG } from "@/config/app";
import { DEFAULT_SETTINGS } from "@/mock/settings";

export const useSettingsStore = create(
  persist(
    (set) => ({
      settings: { ...DEFAULT_SETTINGS },
      hydrated: false,
      updateSettings: (patch) =>
        set((state) => ({ settings: { ...state.settings, ...patch } })),
      replaceSettings: (settings) =>
        set((state) => {
          const next = {
            ...DEFAULT_SETTINGS,
            ...settings,
            nextInvoiceNumber: Math.max(
              Number(state.settings.nextInvoiceNumber) || 1,
              Number(settings?.nextInvoiceNumber) || 1
            ),
          };
          // Skip no-op cloud echoes so the whole app does not re-render.
          const prev = state.settings;
          const keys = Object.keys(next);
          if (
            keys.length === Object.keys(prev).length &&
            keys.every((key) => Object.is(prev[key], next[key]))
          ) {
            return state;
          }
          return { settings: next };
        }),
      setHydrated: (hydrated) => set({ hydrated }),
    }),
    {
      name: `${APP_CONFIG.storagePrefix}-settings`,
      version: 2,
      skipHydration: true,
      partialize: (state) => ({ settings: state.settings }),
      migrate: (persisted) => ({
        settings: { ...DEFAULT_SETTINGS, ...(persisted?.settings || {}) },
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    }
  )
);
