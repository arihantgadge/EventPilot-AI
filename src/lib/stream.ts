import { ApiError } from "./errors";

/**
 * Streams newline-delimited JSON so the browser can render agent activity live.
 * Errors inside the work function are sent as a final {type:"error"} line.
 */
export function ndjsonStream(work: (send: (obj: Record<string, unknown>) => void) => Promise<void>): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send = (obj: Record<string, unknown>) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
        } catch {
          closed = true; // client went away; keep working so the plan is still saved
        }
      };
      try {
        await work(send);
      } catch (err) {
        const message = err instanceof ApiError ? err.message : "Something went wrong while the agents were working. Please try again.";
        if (!(err instanceof ApiError)) console.error("[stream]", err);
        send({ type: "error", message, status: err instanceof ApiError ? err.status : 500 });
      } finally {
        closed = true;
        try { controller.close(); } catch { /* already closed */ }
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" } });
}

/** Visual pacing between agent steps so people can follow the activity panel. */
export const AGENT_STEP_DELAY_MS = 160;
