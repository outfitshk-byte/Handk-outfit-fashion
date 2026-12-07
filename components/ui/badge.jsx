import { cn } from "@/lib/utils";

const tones = {
  brand: "bg-brand-soft text-brand",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  error: "bg-error-soft text-error",
  info: "bg-info-soft text-info",
  muted: "bg-surface-2 text-secondary",
  accent: "bg-accent-soft text-accent",
};

export function Badge({ className, tone = "muted", ...props }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase",
        tones[tone],
        className
      )}
      {...props}
    />
  );
}

export function StockBadge({ status, labels, className }) {
  const map = {
    in: { tone: "success", label: labels?.in ?? "In stock" },
    low: { tone: "warning", label: labels?.low ?? "Low stock" },
    out: { tone: "error", label: labels?.out ?? "Out of stock" },
  };
  const item = map[status] ?? map.in;
  return (
    <Badge tone={item.tone} className={className}>
      {item.label}
    </Badge>
  );
}
