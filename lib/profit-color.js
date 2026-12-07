import { cn } from "@/lib/utils";

/**
 * Profit / margin text colors site-wide:
 * - gain  → green
 * - loss  → white (dark) / ink (light) — never red
 * - zero  → muted
 */
export function profitToneClass(value, { emphasize = true } = {}) {
  const amount = Number(value) || 0;
  if (amount > 0) return cn(emphasize && "font-medium", "text-success");
  if (amount < 0) return cn(emphasize && "font-medium", "text-loss");
  return "text-muted";
}

/** Sale / list price tinted by unit margin when the viewer can see profit. */
export function priceMarginClass(salePrice, costPrice, { canView = true } = {}) {
  if (!canView) return undefined;
  const margin = (Number(salePrice) || 0) - (Number(costPrice) || 0);
  if (margin > 0) return "text-success";
  if (margin < 0) return "text-loss";
  return undefined;
}
