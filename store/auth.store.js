"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { APP_CONFIG } from "@/config/app";

export const useAuthStore = create(
  persist(
    (set) => ({
      user: null,
      remember: true,
      hydrated: false,
      authReady: false,
      setSession: (user, remember = true) => set({ user, remember }),
      clearSession: () => set({ user: null }),
      setRemember: (remember) => set({ remember }),
      updateUser: (patch) =>
        set((state) => ({
          user: state.user ? { ...state.user, ...patch } : null,
        })),
      setHydrated: (hydrated) => set({ hydrated }),
      setAuthReady: (authReady) => set({ authReady }),
    }),
    {
      name: `${APP_CONFIG.storagePrefix}-auth`,
      version: 3,
      skipHydration: true,
      partialize: (state) => ({
        user: state.remember ? state.user : null,
        remember: state.remember,
      }),
      migrate: () => ({
        user: null,
        remember: true,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    }
  )
);
