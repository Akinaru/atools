import { handleMcp } from "@/apps/monnaie/mcp";
import { isMcpToken } from "@/lib/auth";
import { clientIp, hit, underLimit } from "@/lib/rate-limit";

// Read-only MCP endpoint (Streamable HTTP, stateless) at /api/mcp/<ATOOLS_MCP_TOKEN>. The secret is in
// the URL because assistants such as ChatGPT cannot send a custom header. It stays off every other surface,
// and a wrong token answers 404 (the endpoint looks absent), with a limit on wrong guesses per IP.
export async function POST(request: Request, ctx: RouteContext<"/api/mcp/[token]">) {
  const ip = clientIp(request.headers);
  if (!underLimit(`mcp-bad:${ip}`, 20)) return new Response("Trop d'essais.", { status: 429 });
  if (!isMcpToken((await ctx.params).token)) {
    hit(`mcp-bad:${ip}`);
    return new Response("Not found", { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON invalide." } }, { status: 400 });
  }
  const messages = Array.isArray(body) ? body : [body];
  const replies = (await Promise.all(messages.map((m) => handleMcp(m && typeof m === "object" ? m : {})))).filter((r) => r !== null);
  if (!replies.length) return new Response(null, { status: 202 });
  return Response.json(Array.isArray(body) ? replies : replies[0]);
}

// No server-initiated stream: the spec lets a stateless server refuse GET.
export const GET = () => new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
