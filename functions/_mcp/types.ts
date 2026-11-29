import * as z from 'zod/mini';
import type { EventContext } from "@cloudflare/workers-types";
import type { Env } from "../_core/types";

export type McpContext = EventContext<Env, string, unknown>;

/** A JSON-RPC request as sent by any client: every field is checked, nothing is trusted. */
export const jsonRpcRequestSchema = z.looseObject({
    jsonrpc: z.optional(z.string()),
    id: z.optional(z.union([z.string(), z.number(), z.null()])),
    method: z.optional(z.string()),
    params: z.optional(z.looseObject({
        name: z.optional(z.string()),
        arguments: z.optional(z.record(z.string(), z.unknown())),
    })),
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
