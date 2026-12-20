import crypto from "node:crypto";
import { run } from "../db";
import { recall, remember } from "../repo/events";
import type { ActivityEvent, AgentName } from "../types";

export type Emit = (e: ActivityEvent) => void;

/** Shared event memory: an in-process map mirrored to the event_memory table so every agent reads the same facts. */
export class SharedMemory {
  private store = new Map<string, unknown>();
  constructor(private eventId: number | null, private onWrite?: (key: string, value: unknown, source: string) => void) {}

  get<T>(key: string): T | undefined {
    if (this.store.has(key)) return this.store.get(key) as T;
    if (this.eventId) {
      const v = recall<T>(this.eventId, key);
      if (v !== null) {
        this.store.set(key, v);
        return v;
      }
    }
    return undefined;
  }

  set(key: string, value: unknown, source: AgentName | "user") {
    this.store.set(key, value);
    if (this.eventId) remember(this.eventId, key, value, source);
    this.onWrite?.(key, value, source);
  }

  bindEvent(eventId: number) {
    this.eventId = eventId;
    for (const [k, v] of this.store) remember(eventId, k, v, "orchestrator");
  }
}

export interface AgentContext {
  runId: string;
  eventId: number | null;
  userId: number;
  useAI: boolean;
  delayMs: number;
  memory: SharedMemory;
  log: (agent: AgentName, kind: ActivityEvent["kind"], message: string, data?: unknown) => void;
  pause: () => Promise<void>;
}

export function newRunId() {
  return `run_${crypto.randomBytes(6).toString("hex")}`;
}

export function createContext(opts: { userId: number; eventId?: number | null; emit?: Emit; useAI?: boolean; delayMs?: number; runId?: string }): AgentContext {
  const runId = opts.runId ?? newRunId();
  const ctx: AgentContext = {
    runId,
    eventId: opts.eventId ?? null,
    userId: opts.userId,
    useAI: opts.useAI ?? false,
    delayMs: opts.delayMs ?? 0,
    memory: undefined as unknown as SharedMemory,
    log: (agent, kind, message, data) => {
      const event: ActivityEvent = { runId, agent, kind, message, data, at: new Date().toISOString() };
      if (ctx.eventId) {
        run(
          "INSERT INTO agent_runs (event_id, run_id, agent, kind, message, data) VALUES (?, ?, ?, ?, ?, ?)",
          ctx.eventId, runId, agent, kind, message, data === undefined ? null : JSON.stringify(data),
        );
      }
      opts.emit?.(event);
    },
    pause: () => (ctx.delayMs > 0 ? new Promise((r) => setTimeout(r, ctx.delayMs)) : Promise.resolve()),
  };
  ctx.memory = new SharedMemory(ctx.eventId, (key, value, source) => {
    ctx.log(source === "user" ? "orchestrator" : (source as AgentName), "memory", `Saved ${key} to shared event memory`, { key, value });
  });
  return ctx;
}
