import { exports } from "cloudflare:workers";

/** Shared MCP + REST fetch client for Worker integration tests. */
export function createClient(ip: string) {
  let id = 0;
  async function rpc(method: string, params: unknown) {
    const r = await exports.default.fetch("http://localhost/mcp", {
      method: "POST",
      headers: { Host: "localhost", "CF-Connecting-IP": ip, "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
    });
    let body = await r.text();
    if (r.headers.get("Content-Type")?.includes("event-stream")) body = body.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5)).at(-1)!;
    return JSON.parse(body);
  }
  async function mcp(tool: string, args: Record<string, unknown>) {
    const j = await rpc("tools/call", { name: tool, arguments: args });
    if (!j.result) throw new Error(JSON.stringify(j));
    const text: string = j.result.content[0].text;
    return text.startsWith("{") ? JSON.parse(text) : { error: text };
  }
  async function rest(roomId: string, route: string, key: string, body?: unknown) {
    const r = await exports.default.fetch(`http://localhost/s/${roomId}/${route}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "CF-Connecting-IP": ip },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: r.status, json: await r.json<any>() };
  }
  return { rpc, mcp, rest };
}
