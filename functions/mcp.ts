import type { PagesFunction } from "@cloudflare/workers-types";
import type { Env } from "./_core/types";

/**
 * Cloudflare Pages Function entrypoint for /mcp endpoint.
 */
// Imported on demand: the MCP tools and their zod schemas stay out of every other request's isolate start.
export const onRequest: PagesFunction<Env> = async (ctx) => {
    const { handleMcpRequest } = await import("./_mcp/rpc");
    return handleMcpRequest(ctx);
};
