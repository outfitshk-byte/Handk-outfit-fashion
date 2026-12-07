"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/provider";

export function Dropdown({
  trigger,
  children,
  align = "end",
  open,
  onOpenChange,
  contentClassName,
}) {
  const { dir } = useI18n();
  return (
    <DropdownMenu.Root dir={dir} open={open} onOpenChange={onOpenChange} modal={false}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={8}
          collisionPadding={12}
          className={cn(
            "dropdown-panel z-[90] min-w-[var(--radix-dropdown-menu-trigger-width,16rem)] overflow-hidden rounded-[12px] border border-border bg-card p-1 shadow-[var(--shadow)] outline-none",
            contentClassName
          )}
        >
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function DropdownLabel({ className, ...props }) {
  return (
    <DropdownMenu.Label
      className={cn("px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted", className)}
      {...props}
    />
  );
}

export function DropdownItem({ className, inset, ...props }) {
  return (
    <DropdownMenu.Item
      className={cn(
        "flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none",
        "text-foreground data-[highlighted]:bg-surface-2 data-[disabled]:pointer-events-none data-[disabled]:opacity-40",
        inset && "ps-8",
        className
      )}
      {...props}
    />
  );
}

export function DropdownSeparator({ className, ...props }) {
  return (
    <DropdownMenu.Separator className={cn("my-1 h-px bg-border", className)} {...props} />
  );
}
