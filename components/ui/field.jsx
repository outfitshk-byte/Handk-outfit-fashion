import { cn } from "@/lib/utils";

export function Label({ className, ...props }) {
  return (
    <label
      className={cn("mb-1.5 block text-xs font-medium text-secondary", className)}
      {...props}
    />
  );
}

export function Field({ label, htmlFor, error, children, className }) {
  return (
    <div className={className}>
      {label ? <Label htmlFor={htmlFor}>{label}</Label> : null}
      {children}
      {error ? <p className="mt-1 text-xs text-error">{error}</p> : null}
    </div>
  );
}
