import { cn } from "@/lib/utils";

export function EmptyState({ icon: Icon, title, body, action, className }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-[10px] border border-dashed border-border bg-surface/50 px-6 py-12 text-center",
        className
      )}
    >
      {Icon ? (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-brand-soft text-brand">
          <Icon className="h-5 w-5" />
        </div>
      ) : null}
      <p className="text-sm font-semibold">{title}</p>
      {body ? <p className="mt-1 max-w-sm text-xs text-secondary">{body}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }) {
  return (
    <div className={cn("animate-pulse rounded-md bg-surface-2", className)} />
  );
}
