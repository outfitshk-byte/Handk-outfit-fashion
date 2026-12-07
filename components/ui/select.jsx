"use client";

import { Children, forwardRef, isValidElement, useMemo, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Dropdown, DropdownItem } from "@/components/ui/dropdown";
import { cn } from "@/lib/utils";

function readOptions(children) {
  return Children.toArray(children)
    .filter((child) => isValidElement(child) && child.type === "option")
    .map((child) => ({
      value: String(child.props.value ?? ""),
      label: child.props.children,
      disabled: Boolean(child.props.disabled),
    }));
}

export const Select = forwardRef(function Select(
  {
    className,
    children,
    value,
    defaultValue,
    onChange,
    onBlur,
    name,
    disabled,
    id,
    "aria-label": ariaLabel,
  },
  ref
) {
  const options = useMemo(() => readOptions(children), [children]);
  const [open, setOpen] = useState(false);
  const [uncontrolled, setUncontrolled] = useState(
    defaultValue ?? options[0]?.value ?? ""
  );
  const current = value !== undefined ? String(value) : String(uncontrolled);
  const selected = options.find((option) => option.value === current) ?? options[0];

  const commit = (next) => {
    if (value === undefined) setUncontrolled(next);
    onChange?.({
      target: { name, value: next },
      currentTarget: { name, value: next },
    });
    setOpen(false);
  };

  return (
    <div className={cn("relative", className)}>
      <select
        ref={ref}
        id={id}
        name={name}
        disabled={disabled}
        value={current}
        onChange={(event) => commit(event.target.value)}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
      >
        {children}
      </select>
      <Dropdown
        open={open}
        onOpenChange={(next) => {
          if (disabled) return;
          setOpen(next);
          if (!next) onBlur?.({ target: { name, value: current } });
        }}
        align="start"
        contentClassName="min-w-[var(--radix-dropdown-menu-trigger-width)] max-h-64 overflow-auto p-1"
        trigger={
          <button
            type="button"
            disabled={disabled}
            aria-label={ariaLabel}
            className={cn(
              "flex h-10 w-full items-center justify-between gap-2 rounded-[10px] border border-border bg-surface px-3 text-start text-sm text-foreground shadow-sm",
              "transition-colors hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50",
              "data-[state=open]:border-border-strong data-[state=open]:bg-surface-2",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            )}
          >
            <span className="min-w-0 truncate">{selected?.label ?? ""}</span>
            <ChevronDown
              className={cn(
                "h-4 w-4 shrink-0 text-muted transition-transform duration-200",
                open && "rotate-180"
              )}
            />
          </button>
        }
      >
        {options.map((option) => (
          <DropdownItem
            key={option.value || "__empty"}
            disabled={option.disabled}
            onSelect={() => commit(option.value)}
            className="justify-between"
          >
            <span className="truncate">{option.label}</span>
            {option.value === current ? <Check className="h-4 w-4 shrink-0 text-brand" /> : null}
          </DropdownItem>
        ))}
      </Dropdown>
    </div>
  );
});
