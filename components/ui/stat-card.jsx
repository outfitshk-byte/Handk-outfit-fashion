import { cn } from "@/lib/utils";

export function StatCard({ label, value, hint, icon: Icon, tone = "brand" }) {
  const tones = {
    brand: "text-brand bg-brand-soft",
    success: "text-success bg-success-soft",
    warning: "text-warning bg-warning-soft",
    accent: "text-accent bg-accent-soft",
    info: "text-info bg-info-soft",
  };
  return (
    <div className="card-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            {label}
          </p>
          <p className="mt-2 font-display text-2xl tracking-wide">{value}</p>
          {hint ? <p className="mt-1 text-xs text-secondary">{hint}</p> : null}
        </div>
        {Icon ? (
          <div className={cn("flex h-10 w-10 items-center justify-center rounded-lg", tones[tone])}>
            <Icon className="h-5 w-5" />
          </div>
        ) : null}
      </div>
    </div>
  );
}
