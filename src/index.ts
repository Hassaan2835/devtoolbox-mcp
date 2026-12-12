#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { generateUuids } from "./tools/uuid.js";
import { hashText } from "./tools/hash.js";

const server = new McpServer({
  name: "devtoolbox-mcp",
  version: "0.1.0",
});

server.registerTool(
  "uuid_generate",
  {
    title: "Generate UUIDs",
    description: "Generate one or more random UUIDs (version 4).",
    inputSchema: {
      count: z
        .number()
        .int()
        .min(1)
        .max(100)
        .default(1)
        .describe("How many UUIDs to generate (1-100)."),
    },
  },
  async ({ count }) => ({
    content: [{ type: "text" as const, text: generateUuids(count).join("\n") }],
  }),
);

server.registerTool(
  "hash_text",
  {
    title: "Hash text",
    description:
      "Hash text with MD5, SHA-1, SHA-256 or SHA-512 and return the hex digest.",
    inputSchema: {
      text: z.string().describe("The text to hash."),
      algorithm: z
        .enum(["md5", "sha1", "sha256", "sha512"])
        .default("sha256")
        .describe("Hash algorithm to use."),
    },
  },
  async ({ text, algorithm }) => ({
    content: [{ type: "text" as const, text: hashText(text, algorithm) }],
  }),
);

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("devtoolbox-mcp running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
