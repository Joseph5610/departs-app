import type { PagesFunction } from "@cloudflare/workers-types";
import type { Env } from "../_core/types";
import { jsonRpcRequestSchema, toolCallParamsSchema } from "./types";
import { cityNames } from "../../shared/cities";
import { MCP_TOOLS } from "./tools";
import { readBoundedText } from "../_core/apiUtils";
import { MCP_HEADERS, MAX_MCP_BODY_BYTES } from "./utils";
import { handleToolCall } from "./handlers";

/**
 * Cloudflare Pages Function handler for /mcp
 */
export const handleMcpRequest: PagesFunction<Env> = async (ctx) => {
    const { request } = ctx;

    if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: MCP_HEADERS });
    }

    if (request.method === "GET") {
        const accept = request.headers.get("accept") || "";

        // Streamable HTTP: a server that never pushes answers the client's SSE GET with 405, so the client stops reopening it.
        if (accept.includes("text/event-stream")) {
            return new Response("SSE stream not offered", { status: 405, headers: { ...MCP_HEADERS, Allow: "POST, OPTIONS" } });
        }

        return new Response(JSON.stringify({
            status: "ok",
            name: "departs-mcp",
            version: "1.0.0",
            description: `Remote Model Context Protocol (MCP) Server for real-time Czech and Slovak public transit in ${cityNames('and')}`,
            documentation: new URL(request.url).origin,
            endpoint: `${new URL(request.url).origin}/mcp`,
            tools_count: MCP_TOOLS.length
        }, null, 2), {
            headers: {
                ...MCP_HEADERS,
                "Content-Type": "application/json"
            }
        });
    }

    if (request.method === "POST") {
        try {
            const raw = await readBoundedText(request, MAX_MCP_BODY_BYTES);
            if (raw === null) {
                return new Response(JSON.stringify({
                    jsonrpc: "2.0",
                    id: null,
                    error: { code: -32600, message: `Request body exceeds ${MAX_MCP_BODY_BYTES} bytes` }
                }), { status: 413, headers: { ...MCP_HEADERS, "Content-Type": "application/json" } });
            }

            const parsed = jsonRpcRequestSchema.safeParse(JSON.parse(raw));
            const { jsonrpc, id, method, params } = parsed.success ? parsed.data : {};

            if (jsonrpc !== "2.0") {
                return new Response(JSON.stringify({
                    jsonrpc: "2.0",
                    id: id ?? null,
                    error: { code: -32600, message: "Invalid Request: jsonrpc must be '2.0'" }
                }), { status: 400, headers: { ...MCP_HEADERS, "Content-Type": "application/json" } });
            }

            if (method === "initialize") {
                return new Response(JSON.stringify({
                    jsonrpc: "2.0",
                    id,
                    result: {
                        protocolVersion: "2024-11-05",
                        capabilities: {
                            tools: {}
                        },
                        authentication: {
                            type: "none"
                        },
                        serverInfo: {
                            name: "departs-mcp",
                            version: "1.0.0"
                        }
                    }
                }), { headers: { ...MCP_HEADERS, "Content-Type": "application/json" } });
            }

            if (method === "notifications/initialized") {
                return new Response(JSON.stringify({ jsonrpc: "2.0", result: {} }), {
                    headers: { ...MCP_HEADERS, "Content-Type": "application/json" }
                });
            }

            if (method === "ping") {
                return new Response(JSON.stringify({ jsonrpc: "2.0", id, result: {} }), {
                    headers: { ...MCP_HEADERS, "Content-Type": "application/json" }
                });
            }

            if (method === "tools/list") {
                return new Response(JSON.stringify({
                    jsonrpc: "2.0",
                    id,
                    result: {
                        tools: MCP_TOOLS
                    }
                }), { headers: { ...MCP_HEADERS, "Content-Type": "application/json" } });
            }

            if (method === "tools/call") {
                const call = toolCallParamsSchema.safeParse(params);
                const toolName = (call.success ? call.data.name : undefined) ?? "";
                const toolArgs = (call.success ? call.data.arguments : undefined) ?? {};
                try {
                    const resultData = await handleToolCall(toolName, toolArgs, ctx);
                    return new Response(JSON.stringify({
                        jsonrpc: "2.0",
                        id,
                        result: {
                            content: [
                                {
                                    type: "text",
                                    text: JSON.stringify(resultData)
                                }
                            ]
                        }
                    }), { headers: { ...MCP_HEADERS, "Content-Type": "application/json" } });
                } catch (toolErr: unknown) {
                    const errMsg = toolErr instanceof Error ? toolErr.message : String(toolErr);
                    return new Response(JSON.stringify({
                        jsonrpc: "2.0",
                        id,
                        result: {
                            isError: true,
                            content: [
                                {
                                    type: "text",
                                    text: `Tool Execution Error: ${errMsg}`
                                }
                            ]
                        }
                    }), { headers: { ...MCP_HEADERS, "Content-Type": "application/json" } });
                }
            }

            return new Response(JSON.stringify({
                jsonrpc: "2.0",
                id,
                error: { code: -32601, message: `Method not found: ${method}` }
            }), { status: 404, headers: { ...MCP_HEADERS, "Content-Type": "application/json" } });

        } catch (err: unknown) {
            const errMsg = err instanceof Error ? err.message : String(err);
            return new Response(JSON.stringify({
                jsonrpc: "2.0",
                id: null,
                error: { code: -32700, message: `Parse error: ${errMsg}` }
            }), { status: 400, headers: { ...MCP_HEADERS, "Content-Type": "application/json" } });
        }
    }

    return new Response("Method not allowed", { status: 405, headers: MCP_HEADERS });
};
