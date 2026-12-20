import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";

export const MODEL = "claude-opus-5-5";
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

const state = globalThis as unknown as { __epAiDisabledReason?: string | null; __epClient?: Anthropic };

/**
 * AI is used when credentials exist on the server: ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN,
 * or an `ant auth login` profile. EP_DEMO_MODE=1 forces demonstration mode.
 * Credentials never leave the server; the browser only sees results.
 */
export function aiStatus(): { enabled: boolean; mode: "claude" | "demo"; reason: string } {
  if (process.env.EP_DEMO_MODE === "1") return { enabled: false, mode: "demo", reason: "Demonstration mode is forced by EP_DEMO_MODE=1." };
  if (state.__epAiDisabledReason) return { enabled: false, mode: "demo", reason: state.__epAiDisabledReason };
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) return { enabled: true, mode: "claude", reason: "Connected with server credentials." };
  const profileDir = path.join(os.homedir(), ".config", "anthropic");
  if (fs.existsSync(profileDir)) return { enabled: true, mode: "claude", reason: "Connected with an ant auth login profile." };
  return { enabled: false, mode: "demo", reason: "No Claude credentials found on the server." };
}

export function isAIEnabled() {
  return aiStatus().enabled;
}

function client(): Anthropic {
  if (!state.__epClient) state.__epClient = new Anthropic({ maxRetries: 2, timeout: 120_000 });
  return state.__epClient;
}

function disableOnAuthError(err: unknown) {
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    state.__epAiDisabledReason = "Claude credentials were rejected, so the app switched to demonstration mode.";
  } else if (err instanceof Error && /credentials|api key|authentication/i.test(err.message) && !(err instanceof Anthropic.APIError)) {
    state.__epAiDisabledReason = "No usable Claude credentials, so the app switched to demonstration mode.";
  }
}

export class AIUnavailable extends Error {}

function textOf(content: Anthropic.Beta.Messages.BetaContentBlock[]): string {
  return content.filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text").map((b) => b.text).join("");
}

/**
 * One structured call: the response is constrained to the JSON schema.
 * Server side fallbacks are on so a safety decline is retried on a fallback model automatically.
 */
export async function generateJSON(opts: { system: string; user: string; schema: Record<string, unknown>; effort?: "low" | "medium" | "high"; maxTokens?: number }): Promise<unknown> {
  if (!isAIEnabled()) throw new AIUnavailable("AI disabled");
  try {
    const res = await client().beta.messages.create({
      model: MODEL,
      max_tokens: opts.maxTokens ?? 8000,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: opts.system,
      output_config: { effort: opts.effort ?? "low", format: { type: "json_schema", schema: opts.schema } },
      messages: [{ role: "user", content: opts.user }],
    });
    if (res.stop_reason === "refusal") throw new AIUnavailable("The model declined this request.");
    if (res.stop_reason === "max_tokens") throw new AIUnavailable("The model response was cut off.");
    return JSON.parse(textOf(res.content));
  } catch (err) {
    disableOnAuthError(err);
    if (err instanceof AIUnavailable) throw err;
    throw new AIUnavailable(err instanceof Error ? err.message : "AI request failed");
  }
}

/** Plain text generation for drafts, summaries and invitation copy. */
export async function generateText(opts: { system: string; user: string; effort?: "low" | "medium" | "high"; maxTokens?: number }): Promise<string> {
  if (!isAIEnabled()) throw new AIUnavailable("AI disabled");
  try {
    const res = await client().beta.messages.create({
      model: MODEL,
      max_tokens: opts.maxTokens ?? 4000,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: opts.system,
      output_config: { effort: opts.effort ?? "low" },
      messages: [{ role: "user", content: opts.user }],
    });
    if (res.stop_reason === "refusal") throw new AIUnavailable("The model declined this request.");
    return textOf(res.content).trim();
  } catch (err) {
    disableOnAuthError(err);
    if (err instanceof AIUnavailable) throw err;
    throw new AIUnavailable(err instanceof Error ? err.message : "AI request failed");
  }
}

/** Document (PDF) analysis with a structured result. */
export async function analyzeDocumentJSON(opts: { system: string; prompt: string; pdfBase64: string; schema: Record<string, unknown> }): Promise<unknown> {
  if (!isAIEnabled()) throw new AIUnavailable("AI disabled");
  try {
    const res = await client().beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: opts.system,
      output_config: { effort: "medium", format: { type: "json_schema", schema: opts.schema } },
      messages: [{
        role: "user",
        content: [
          { type: "document", source: { type: "base64", media_type: "application/pdf", data: opts.pdfBase64 } },
          { type: "text", text: opts.prompt },
        ],
      }],
    });
    if (res.stop_reason === "refusal") throw new AIUnavailable("The model declined this request.");
    return JSON.parse(textOf(res.content));
  } catch (err) {
    disableOnAuthError(err);
    if (err instanceof AIUnavailable) throw err;
    throw new AIUnavailable(err instanceof Error ? err.message : "AI request failed");
  }
}

export function anthropic() {
  if (!isAIEnabled()) throw new AIUnavailable("AI disabled");
  return client();
}

export { FALLBACK_BETA, disableOnAuthError };
