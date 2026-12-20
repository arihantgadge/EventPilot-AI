import { z } from "zod";
import { ApiError, ok, parseBody, withUser } from "@/lib/api";
import { run } from "@/lib/db";
import { getVendorForUser } from "@/lib/repo/catalog";

const Body = z.object({
  title: z.string().trim().min(3).max(120), description: z.string().trim().min(5).max(600),
  kind: z.enum(["venue", "service", "package", "rental", "product"]), price: z.number().int().min(1),
  unit: z.enum(["event", "plate", "day", "unit", "set", "pair"]), minQty: z.number().int().min(1).default(1),
  stock: z.number().int().min(0).nullable().default(null), deposit: z.number().int().min(0).default(0),
  capacityMin: z.number().int().min(1).nullable().default(null), capacityMax: z.number().int().min(1).nullable().default(null),
  attributes: z.record(z.string(), z.unknown()).default({}),
});

export const POST = withUser(async (req, { user }) => {
  const vendor = getVendorForUser(user.id);
  if (!vendor) throw new ApiError(404, "No vendor profile is linked to this account.");
  const b = await parseBody(req, Body);
  const id = run(
    `INSERT INTO listings (vendor_id, category, kind, title, description, price, unit, min_qty, capacity_min, capacity_max, stock, deposit, attributes, image)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    vendor.id, vendor.category, b.kind, b.title, b.description, b.price, b.unit, b.minQty, b.capacityMin, b.capacityMax, b.stock, b.deposit, JSON.stringify(b.attributes), vendor.image,
  ).lastId;
  return ok({ id }, { status: 201 });
}, { role: "vendor" });
