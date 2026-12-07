import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().min(1, "validation.required").email("validation.email"),
  password: z.string().min(1, "validation.required"),
  remember: z.boolean().optional(),
});

export const productSchema = z.object({
  name: z.string().min(2, "validation.required"),
  articleNumber: z.string().min(2, "validation.required"),
  barcode: z.string().optional().default(""),
  categoryId: z.string().min(1, "validation.required"),
  brand: z.string().min(1, "validation.required"),
  color: z.string().min(1, "validation.required"),
  size: z.string().min(1, "validation.required"),
  costPrice: z.coerce.number().min(0, "validation.positive"),
  salePrice: z.coerce.number().min(0, "validation.positive"),
  stock: z.coerce.number().int().min(0, "validation.positive"),
  lowStockThreshold: z.coerce.number().int().min(0, "validation.positive"),
  description: z.string().optional(),
  status: z.enum(["active", "disabled"]),
});

export const userSchema = z
  .object({
    name: z.string().min(2, "validation.required"),
    email: z.string().email("validation.email"),
    phone: z.string().min(6, "validation.required"),
    role: z.enum(["owner", "manager", "cashier", "salesman"]),
    status: z.enum(["active", "disabled"]),
    code: z.string().optional(),
    password: z.string().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.role === "salesman" && !String(value.code || "").trim()) {
      ctx.addIssue({ code: "custom", path: ["code"], message: "validation.required" });
    }
  });

export const stockAdjustSchema = z.object({
  stock: z.coerce.number().int().min(0, "validation.positive"),
  reason: z.string().min(2, "validation.required"),
});
