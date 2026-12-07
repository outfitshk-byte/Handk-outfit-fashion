"use client";

import { ChevronDown, LogOut, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Dropdown, DropdownItem, DropdownSeparator } from "@/components/ui/dropdown";
import { useI18n } from "@/i18n/provider";
import { useAuthStore } from "@/store/auth.store";
import { authService } from "@/services/auth.service";
import { ROUTES } from "@/constants/routes";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

function AvatarMark({ name, size = "md" }) {
  const letter = name?.trim()?.slice(0, 1)?.toUpperCase() || "?";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-ink font-semibold text-paper",
        size === "sm" ? "h-8 w-8 text-[11px]" : "h-9 w-9 text-xs"
      )}
    >
      {letter}
    </span>
  );
}

export function UserMenu() {
  const { t } = useI18n();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  return (
    <Dropdown
      contentClassName="w-[280px]"
      trigger={
        <button
          type="button"
          aria-label={t("nav.profile")}
          className={cn(
            "group flex h-10 shrink-0 items-center gap-2 overflow-hidden rounded-[10px] border border-border bg-surface px-1.5 pe-1.5",
            "text-start transition-colors hover:bg-surface-2 data-[state=open]:border-border-strong data-[state=open]:bg-surface-2",
            "md:h-11 md:w-[15.25rem] md:pe-2"
          )}
        >
          <AvatarMark name={user?.name} size="sm" />
          <span className="hidden min-w-0 flex-1 overflow-hidden md:flex md:flex-col md:justify-center md:gap-1">
            <span className="truncate text-xs font-semibold leading-none">{user?.name}</span>
            <Badge
              tone="brand"
              className="h-4 w-fit max-w-full min-w-0 self-start truncate px-1.5 py-0 text-[10px] leading-none tracking-normal"
            >
              {t(`roles.${user?.role}`)}
            </Badge>
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted transition-transform duration-200 group-data-[state=open]:rotate-180" />
        </button>
      }
    >
      <DropdownItem onSelect={() => router.push(ROUTES.profile)}>
        <UserRound className="h-4 w-4 text-muted" />
        {t("nav.profile")}
      </DropdownItem>
      <DropdownSeparator />
      <DropdownItem
        onSelect={async () => {
          await authService.logout();
          router.replace(ROUTES.login);
        }}
      >
        <LogOut className="h-4 w-4 text-muted" />
        {t("nav.logout")}
      </DropdownItem>
    </Dropdown>
  );
}
