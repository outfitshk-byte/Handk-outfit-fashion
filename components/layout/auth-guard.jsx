"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth.store";
import { ROUTES } from "@/constants/routes";

export function AuthGuard({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const hydrated = useAuthStore((s) => s.hydrated);
  const authReady = useAuthStore((s) => s.authReady);
  const ready = hydrated && authReady;

  useEffect(() => {
    if (!ready) return;
    if (!user && pathname !== ROUTES.login) {
      router.replace(ROUTES.login);
    }
    if (user && pathname === ROUTES.login) {
      router.replace(ROUTES.dashboard);
    }
  }, [ready, user, pathname, router]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b0b0b] text-[#f4f0e6]">
        <div className="text-center">
          <div className="mx-auto h-1 w-24 overflow-hidden rounded-full bg-white/10">
            <div className="h-full w-1/2 animate-pulse bg-brand" />
          </div>
          <p className="mt-4 font-display tracking-[0.28em] text-sm">H&K OUTFITS</p>
        </div>
      </div>
    );
  }

  return children;
}
