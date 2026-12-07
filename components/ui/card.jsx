import { cn } from "@/lib/utils";

export function Card({ className, ...props }) {
  return <div className={cn("card-surface p-5", className)} {...props} />;
}

export function CardHeader({ className, title, subtitle, action }) {
  return (
    <div className={cn("mb-4 flex items-start justify-between gap-3", className)}>
      <div>
        {title ? <h3 className="text-sm font-semibold tracking-wide">{title}</h3> : null}
        {subtitle ? <p className="mt-1 text-xs text-secondary">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}
