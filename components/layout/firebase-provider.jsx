"use client";

import { useEffect } from "react";
import { authService } from "@/services/auth.service";
import { loadAnalyticsLazy } from "@/lib/firebase/client";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { useAuthStore } from "@/store/auth.store";

export function FirebaseProvider({ children }) {
  useEffect(() => {
    if (!isFirebaseConfigured()) {
      useAuthStore.getState().setAuthReady(true);
      return undefined;
    }
    const stop = authService.start();
    loadAnalyticsLazy();
    return () => {
      if (typeof stop === "function") stop();
    };
  }, []);

  return children;
}
