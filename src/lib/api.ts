import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { getCurrentUser, type User } from "./auth";
import { ApiError } from "./errors";

export { ApiError };

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function fail(status: number, message: string, details?: unknown) {
  return NextResponse.json({ error: message, details }, { status });
}

type Handler<C> = (req: Request, ctx: C & { user: User }) => Promise<Response> | Response;

/**
 * Wraps a route handler with authentication, role checks and uniform error handling.
 * Every mutating API goes through this so authorization is enforced on the server.
 */
export function withUser<C = unknown>(handler: Handler<C>, opts: { role?: User["role"] } = {}) {
  return async (req: Request, ctx: C) => {
    try {
      const user = await getCurrentUser();
      if (!user) return fail(401, "Sign in to continue.");
      if (opts.role && user.role !== opts.role && user.role !== "admin") {
        return fail(403, "Your account does not have access to this action.");
      }
      return await handler(req, { ...(ctx as C), user });
    } catch (err) {
      return handleError(err);
    }
  };
}

export function withErrors<C = unknown>(handler: (req: Request, ctx: C) => Promise<Response> | Response) {
  return async (req: Request, ctx: C) => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      return handleError(err);
    }
  };
}

export function handleError(err: unknown) {
  if (err instanceof ApiError) return fail(err.status, err.message, err.details);
  if (err instanceof ZodError) {
    const first = err.issues[0];
    const path = first?.path?.join(".");
    return fail(400, path ? `${path}: ${first.message}` : first?.message ?? "Invalid input", err.issues);
  }
  console.error("[api] unexpected error", err);
  return fail(500, "Something went wrong on our side. Please try again.");
}

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ApiError(400, "Request body must be valid JSON.");
  }
  return schema.parse(body);
}

export function intParam(value: string | undefined, name = "id"): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new ApiError(400, `Invalid ${name}.`);
  return n;
}
