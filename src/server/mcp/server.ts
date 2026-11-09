import "server-only";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getSetting } from "@/server/settings";
import { DEFAULT_MCP_PROMPTS, MCP_TOOL_NAMES, MCP_TOOLS, PROMPT_ARG_LABELS, promptArgs } from "./catalog";
import { TOOL_DEFS, type ToolContext } from "./tools";

/**
 * Dựng McpServer cho 1 request (endpoint /mcp chạy stateless).
 * `keyId`/`userId` chỉ để định danh request - tool KHÔNG đọc dữ liệu của người dùng.
 */
export type McpRequestContext = { keyId: string; userId: string; baseUrl: string };

/** Thay {{bien}} bằng giá trị (thiếu thì để trống). */
export function fillPrompt(content: string, args: Record<string, unknown>): string {
  return content
    .replace(/\{\{\s*([a-zA-Z_]\w*)\s*\}\}/g, (_, name: string) => {
      const v = args[name];
      return typeof v === "string" ? v.trim() : "";
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function buildMcpServer(ctx: McpRequestContext): Promise<McpServer> {
  const [cfg, site] = await Promise.all([getSetting("mcp"), getSetting("site")]);
  const toolCtx: ToolContext = { baseUrl: ctx.baseUrl, linkBack: cfg.linkBackToSite, siteName: site.name };

  const toolNames = MCP_TOOL_NAMES.filter((n) => cfg.tools[n]?.enabled !== false);
  const prompts = (cfg.prompts.length ? cfg.prompts : DEFAULT_MCP_PROMPTS).filter((p) => p.enabled);

  const server = new McpServer(
    { name: cfg.serverName, version: "1.0.0" },
    {
      instructions: cfg.instructions || undefined,
      capabilities: {
        ...(toolNames.length ? { tools: {} } : {}),
        ...(prompts.length ? { prompts: {} } : {}),
      },
    },
  );

  for (const name of toolNames) {
    const custom = cfg.tools[name]?.description?.trim();
    TOOL_DEFS[name].register(
      server,
      name,
      { title: MCP_TOOLS[name].title, description: custom || MCP_TOOLS[name].description },
      toolCtx,
    );
  }

  const seen = new Set<string>();
  for (const p of prompts) {
    if (seen.has(p.name)) continue;
    seen.add(p.name);
    const args = promptArgs(p.content);
    const argsSchema: z.ZodRawShape = Object.fromEntries(
      args.map((a) => [
        a,
        z
          .string()
          .optional()
          .describe(PROMPT_ARG_LABELS[a] ?? a),
      ]),
    );
    const render = (values: Record<string, unknown>) => ({
      description: p.description || undefined,
      messages: [{ role: "user" as const, content: { type: "text" as const, text: fillPrompt(p.content, values) } }],
    });
    if (args.length) {
      server.registerPrompt(p.name, { title: p.title, description: p.description, argsSchema }, (values) =>
        render(values),
      );
    } else {
      server.registerPrompt(p.name, { title: p.title, description: p.description }, () => render({}));
    }
  }

  return server;
}
