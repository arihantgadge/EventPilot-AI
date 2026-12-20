import { getCurrentUser } from "@/lib/auth";
import { ApiError } from "@/lib/errors";
import { executeTool, TOOLS, toolInputSchema } from "@/lib/agents/tools";

export const dynamic = "force-dynamic";

/**
 * Model Context Protocol endpoint (Streamable HTTP transport, JSON responses).
 * Authenticate with the personal token from Settings: Authorization: Bearer ep_mcp_...
 */
interface RpcRequest { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> }

const PROTOCOL_VERSION = "2025-06-18";

async function handle(msg: RpcRequest, user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>) {
  const reply = (result: unknown) => ({ jsonrpc: "2.0", id: msg.id ?? null, result });
  const error = (code: number, message: string) => ({ jsonrpc: "2.0", id: msg.id ?? null, error: { code, message } });
  switch (msg.method) {
    case "initialize":
      return reply({ protocolVersion: PROTOCOL_VERSION, capabilities: { tools: { listChanged: false } }, serverInfo: { name: "eventpilot-ai", title: "EventPilot AI", version: "1.0.0" }, instructions: "Tools for planning Indian events: search vendors, check availability, read plans and budgets, modify requirements, scan for cancellations." });
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS.map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: toolInputSchema(t), annotations: { title: t.title, readOnlyHint: t.readOnly, destructiveHint: false, openWorldHint: false } })) });
    case "tools/call": {
      const name = String(msg.params?.name ?? "");
      try {
        const result = await executeTool(name, msg.params?.arguments ?? {}, { userId: user.id, role: user.role });
        return reply({ content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: typeof result === "object" && result !== null && !Array.isArray(result) ? result : { result }, isError: false });
      } catch (err) {
        if (err instanceof ApiError && err.status === 404 && err.message.startsWith("Unknown tool")) return error(-32602, err.message);
        return reply({ content: [{ type: "text", text: err instanceof Error ? err.message : "Tool failed" }], isError: true });
      }
    }
    default:
      return error(-32601, `Method not found: ${msg.method}`);
  }
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Unauthorized. Create a token in Settings and send it as a Bearer token." } }, { status: 401 });
  let body: RpcRequest | RpcRequest[];
  try { body = await req.json(); } catch { return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 }); }
  const messages = Array.isArray(body) ? body : [body];
  const responses = [];
  for (const m of messages) {
    if (m.id === undefined || m.method.startsWith("notifications/")) continue; // notifications get no response
    responses.push(await handle(m, user));
  }
  if (responses.length === 0) return new Response(null, { status: 202 });
  return Response.json(Array.isArray(body) ? responses : responses[0], { headers: { "MCP-Protocol-Version": PROTOCOL_VERSION } });
}

export function GET() {
  return new Response("This MCP server does not offer a server-initiated event stream. POST JSON-RPC messages instead.", { status: 405, headers: { Allow: "POST" } });
}
