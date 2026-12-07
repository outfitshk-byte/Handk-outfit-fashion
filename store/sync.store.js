"use client";

import { create } from "zustand";

export const useSyncStore = create((set, get) => ({
  online: typeof navigator === "undefined" ? true : navigator.onLine,
  pendingWrites: 0,
  fromCache: false,
  hasPendingWrites: false,
  lastSyncedAt: null,
  bootstrapped: false,

  setOnline: (online) => set({ online }),
  setSource: ({ fromCache, hasPendingWrites }) =>
    set({
      fromCache: Boolean(fromCache),
      hasPendingWrites: Boolean(hasPendingWrites),
      ...(hasPendingWrites ? {} : { lastSyncedAt: new Date().toISOString() }),
    }),
  beginWrite: () => set({ pendingWrites: get().pendingWrites + 1, hasPendingWrites: true }),
  endWrite: () =>
    set({
      pendingWrites: Math.max(0, get().pendingWrites - 1),
      hasPendingWrites: Math.max(0, get().pendingWrites - 1) > 0,
      lastSyncedAt: new Date().toISOString(),
    }),
  setBootstrapped: (bootstrapped) => set({ bootstrapped }),
}));
