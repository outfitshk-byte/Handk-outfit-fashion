"use client";

import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n/provider";
import { useAuthStore } from "@/store/auth.store";
import { formatDate, formatDateTime } from "@/lib/format";
import { getPermissions } from "@/lib/permissions";

export function ProfileScreen() {
  const { t } = useI18n();
  const user = useAuthStore((s) => s.user);
  const perms = getPermissions(user?.role);
  if (!user) return null;
  return (
    <div>
      <PageHeader title={t("profile.title")} subtitle={t("profile.subtitle")} />
      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <Card className="text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-ink font-display text-3xl text-paper">
            {user.name.slice(0, 1)}
          </div>
          <h2 className="mt-4 font-display text-2xl">{user.name}</h2>
          <Badge tone="brand" className="mt-2">{t(`roles.${user.role}`)}</Badge>
          <p className="mt-3 text-sm text-secondary">{user.email}</p>
          <p className="text-sm text-secondary">{user.phone}</p>
        </Card>
        <Card>
          <div className="grid gap-3 sm:grid-cols-2 text-sm">
            <p><span className="text-muted">{t("users.created")}:</span> {formatDate(user.createdAt)}</p>
            <p><span className="text-muted">{t("profile.lastActive")}:</span> {formatDateTime(user.lastActiveAt)}</p>
            <p><span className="text-muted">{t("common.status")}:</span> {t(`common.${user.status === "active" ? "active" : "disabled"}`)}</p>
            <p><span className="text-muted">{t("profile.session")}:</span> POS Terminal</p>
          </div>
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            {Object.entries(perms).map(([key, value]) => (
              <div key={key} className="flex justify-between rounded-lg bg-surface-2 px-3 py-2 text-xs">
                <span>{key}</span>
                <span className="font-semibold">{String(value)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
