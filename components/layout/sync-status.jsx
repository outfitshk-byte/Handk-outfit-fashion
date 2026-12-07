"use client";

import { Cloud, CloudOff, RefreshCw } from "lucide-react";
import { useSyncStore } from "@/store/sync.store";
import { useI18n } from "@/i18n/provider";
import { cn } from "@/lib/utils";

export function SyncStatusBadge() {
  const { t } = useI18n();
  const online = useSyncStore((s) => s.online);
  const pendingWrites = useSyncStore((s) => s.pendingWrites);
  const hasPendingWrites = useSyncStore((s) => s.hasPendingWrites);
  const fromCache = useSyncStore((s) => s.fromCache);
  const syncing = pendingWrites > 0 || hasPendingWrites;

  if (!online) {
    return (
      <div
        className={cn(
          "hidden items-center gap-1.5 rounded-[10px] border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-700 sm:flex dark:text-amber-300"
        )}
        title={t("sync.offlineHint")}
      >
        <CloudOff className="h-3.5 w-3.5" />
        {t("sync.offline")}
      </div>
    );
  }

  if (syncing) {
    return (
      <div
        className="hidden items-center gap-1.5 rounded-[10px] border border-brand/30 bg-brand/10 px-2.5 py-1.5 text-[11px] font-semibold text-brand sm:flex"
        title={t("sync.syncingHint")}
      >
        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
        {t("sync.syncing")}
      </div>
    );
  }

  return (
    <div
      className="hidden items-center gap-1.5 rounded-[10px] border border-border bg-surface px-2.5 py-1.5 text-[11px] font-medium text-muted sm:flex"
      title={fromCache ? t("sync.cachedHint") : t("sync.onlineHint")}
    >
      <Cloud className="h-3.5 w-3.5" />
      {t("sync.online")}
    </div>
  );
}

export function OfflineBanner() {
  const { t } = useI18n();
  const online = useSyncStore((s) => s.online);
  if (online) return null;
  return (
    <div className="border-b border-amber-500/30 bg-amber-500/15 px-4 py-2 text-center text-xs font-medium text-amber-800 dark:text-amber-200">
      {t("sync.offlineBanner")}
    </div>
  );
}
