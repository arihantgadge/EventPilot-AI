import { ok } from "@/lib/api";
import { aiStatus, MODEL } from "@/lib/ai/client";

export function GET() {
  const s = aiStatus();
  return ok({ ...s, model: s.enabled ? MODEL : null });
}
