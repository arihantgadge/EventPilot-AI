import { z } from "zod";
import { ApiError, intParam, ok, parseBody, withUser } from "@/lib/api";
import { run } from "@/lib/db";
import { addPackageToCart } from "@/lib/repo/cart";
import { getEventForUser, latestVersion } from "@/lib/repo/events";

const Body = z.object({ tier: z.enum(["essential", "balanced", "premium"]) });

/** Choose a package: every component goes into the cart for this event. */
export const POST = withUser<{ params: Promise<{ id: string }> }>(async (req, { params, user }) => {
  const id = intParam((await params).id);
  getEventForUser(id, user);
  const { tier } = await parseBody(req, Body);
  const v = latestVersion(id);
  const pkg = v?.plan.packages.find((p) => p.tier === tier);
  if (!pkg) throw new ApiError(404, "That package is not available for this event.");
  run("UPDATE events SET selected_tier = ?, updated_at = datetime('now') WHERE id = ?", tier, id);
  const count = addPackageToCart(user.id, id, pkg.items.flatMap((i) => i.components.map((c) => ({ listingId: c.listingId, quantity: c.quantity, days: c.days }))));
  return ok({ cartCount: count, total: pkg.total });
}, { role: "organizer" });
