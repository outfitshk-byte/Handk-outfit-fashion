import { cn } from "@/lib/utils";
import { forwardRef } from "react";

const variants = {
  primary:
    "bg-brand text-on-brand hover:bg-brand-hover shadow-[0_1px_0_rgba(0,0,0,0.15)]",
  secondary:
    "bg-ink text-paper hover:opacity-90",
  outline:
    "border border-border-strong bg-transparent hover:bg-surface-2",
  ghost: "hover:bg-surface-2",
  danger: "bg-error text-white hover:opacity-90",
  soft: "bg-brand-soft text-brand hover:bg-brand hover:text-on-brand",
};

const sizes = {
  xs: "h-7 px-2 text-[11px]",
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-5 text-sm",
  icon: "h-10 w-10 p-0",
};

export const Button = forwardRef(function Button(
  {
    className,
    variant = "primary",
    size = "md",
    type = "button",
    ...props
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-[10px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
});
