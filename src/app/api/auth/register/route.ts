import { z } from "zod";
import { fail, ok, parseBody, withErrors } from "@/lib/api";
import { createSession, createUser, findUserByEmail } from "@/lib/auth-core";
import { setSessionCookie } from "@/lib/auth";
import { run } from "@/lib/db";
import { slugify } from "@/lib/format";
import { notify } from "@/lib/repo/notifications";
import { CATEGORIES } from "@/lib/types";

const Body = z.object({
  name: z.string().trim().min(2, "Enter your full name"),
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(8, "Use at least 8 characters"),
  role: z.enum(["organizer", "vendor"]),
  city: z.string().min(2).default("Pune"),
  business: z.object({ name: z.string().min(2), category: z.enum(CATEGORIES), area: z.string().min(2) }).optional(),
});

export const POST = withErrors(async (req) => {
  const body = await parseBody(req, Body);
  if (findUserByEmail(body.email)) return fail(409, "An account with this email already exists. Sign in instead.");
  if (body.role === "vendor" && !body.business) return fail(400, "Add your business name, category and area.");
  const userId = createUser(body);
  if (body.role === "vendor" && body.business) {
    run(
      `INSERT INTO vendors (user_id, name, slug, category, city, area, rating, reviews_count, description, image, verified, tags)
       VALUES (?, ?, ?, ?, ?, ?, 4.0, 0, ?, ?, 0, '[]')`,
      userId, body.business.name, `${slugify(body.business.name)}-${userId}`, body.business.category, body.city, body.business.area,
      `${body.business.name} is a new ${body.business.category} partner in ${body.business.area}, ${body.city}.`,
      "https://images.unsplash.com/photo-1511795409834-ef04bbd61622?w=900&q=70&auto=format&fit=crop",
    );
  }
  notify({ userId, type: "system", title: "Welcome to EventPilot AI", body: body.role === "vendor" ? "Add listings with prices and stock so organizers can book you." : "Describe your first event on the AI planner to get bookable packages.", link: body.role === "vendor" ? "/vendor" : "/planner" });
  const { token, expires } = createSession(userId);
  await setSessionCookie(token, expires);
  return ok({ redirect: body.role === "vendor" ? "/vendor" : "/planner" }, { status: 201 });
});
