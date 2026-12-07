import { cn } from "@/lib/utils";

export function TableWrap({ children, className, tableClassName, compact = false }) {
  return (
    <div className={cn("rounded-[10px] border border-border", compact ? "overflow-hidden" : "overflow-auto", className)}>
      <table className={cn("w-full border-collapse text-sm", compact ? "min-w-0" : "min-w-[720px]", tableClassName)}>{children}</table>
    </div>
  );
}

export function THead({ children }) {
  return (
    <thead className="bg-surface-2 text-[11px] uppercase tracking-[0.14em] text-muted">
      {children}
    </thead>
  );
}

export function Th({ children, className }) {
  return (
    <th className={cn("px-3 py-2.5 text-start font-semibold", className)}>{children}</th>
  );
}

export function Td({ children, className }) {
  return <td className={cn("border-t border-border px-3 py-3 align-middle", className)}>{children}</td>;
}
