import * as z from 'zod/mini';
import type { EventContext } from "@cloudflare/workers-types";
import type { Env } from "../_core/types";

export type McpContext = EventContext<Env, string, unknown>;

/** A JSON-RPC request's envelope as sent by any client; `params` is read on its own, so a bad one keeps the id. */
export const jsonRpcRequestSchema = z.looseObject({
    jsonrpc: z.optional(z.string()),
    id: z.optional(z.union([z.string(), z.number(), z.null()])),
    method: z.optional(z.string()),
    params: z.optional(z.unknown()),
});

/** A `tools/call`'s name and arguments; anything else in either reads as absent. */
export const toolCallParamsSchema = z.looseObject({
    name: z.optional(z.catch(z.string(), '')),
    arguments: z.optional(z.catch(z.record(z.string(), z.unknown()), {})),
});

interface McpToolProperty {
    type: string;
    enum?: string[];
    description: string;
}

export interface McpToolInputSchema {
    type: "object";
    properties: Record<string, McpToolProperty>;
    required?: string[];
}

export interface McpToolDefinition {
    name: string;
    description: string;
    inputSchema: McpToolInputSchema;
}
