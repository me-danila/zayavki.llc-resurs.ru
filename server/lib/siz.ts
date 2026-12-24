import { z } from "zod";
import { todayMsk } from "./dates";

export const suits = ["Зимний костюм", "Летний костюм"] as const;
export const shoes = ["Зимняя обувь", "Летняя обувь"] as const;
export const sizes = ["44-46", "48-50", "52-54", "56-58", "60-62", "64-66", "68-70"] as const;
export const heights = ["158-164", "170-176", "182-188", "194-200"] as const;
export const shoeSizes = Array.from({ length: 14 }, (_, i) => String(i + 36));

const id = z.string().min(1).max(128);
const name = z.string().trim().min(1).max(300);
const uniqueIds = (rows: { id: string }[]) => new Set(rows.map(r => r.id)).size === rows.length;

export const directorySchema = z.object({
  sites: z.array(z.object({ id, name })).refine(uniqueIds),
  staff: z.array(z.object({ id, name, position: name })).refine(uniqueIds),
});

export type SizSession = z.infer<typeof directorySchema> & {
  displayName?: string;
  initiator: string;
  mode: "demo" | "preview" | "live";
};

const item = z.object({
  quantity: z.union([z.literal(1), z.literal(2)]),
  previous: z.union([z.literal(""), z.iso.date().refine(d => d >= "1900-01-01" && d <= todayMsk())]),
  notes: z.string().trim().max(300),
});
export const orderSchema = z.object({
  requestNo: z.string().trim().min(1).max(40).regex(/^[^\p{Cc}\p{Zl}\p{Zp}]+$/u),
  siteId: id,
  employees: z.array(z.object({
    id,
    items: z.array(z.union([
      item.extend({ product: z.enum(suits), size: z.enum(sizes), height: z.enum(heights) }),
      item.extend({ product: z.enum(shoes), size: z.enum(shoeSizes) }),
    ])).min(1),
  })).min(1).refine(uniqueIds),
});
export type SizOrder = z.infer<typeof orderSchema>;
