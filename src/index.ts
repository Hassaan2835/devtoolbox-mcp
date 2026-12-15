#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { generateUuids } from "./tools/uuid.js";
import { hashText } from "./tools/hash.js";
import {
  JsonParseError,
  formatJson,
  minifyJson,
  validateJson,
} from "./tools/json.js";
import {
  EncodingError,
  decodeBase64,
  decodeUrl,
  encodeBase64,
  encodeUrl,
} from "./tools/encoding.js";
import {
  JwtError,
  decodeJwt,
  formatDecodedJwt,
  formatJwtInspection,
  inspectJwt,
} from "./tools/jwt.js";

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

function jsonError(error: unknown) {
  const text =
    error instanceof JsonParseError
      ? error.describe()
      : `Invalid JSON: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

server.registerTool(
  "json_format",
  {
    title: "Format JSON",
    description:
      "Pretty-print JSON text with configurable indentation, optionally sorting object keys alphabetically.",
    inputSchema: {
      json: z.string().describe("The JSON text to format."),
      indent: z
        .number()
        .int()
        .min(0)
        .max(8)
        .default(2)
        .describe("Spaces per indentation level (0-8)."),
      sortKeys: z
        .boolean()
        .default(false)
        .describe("Sort object keys alphabetically at every level."),
    },
  },
  async ({ json, indent, sortKeys }) => {
    try {
      return {
        content: [
          { type: "text" as const, text: formatJson(json, { indent, sortKeys }) },
        ],
      };
    } catch (error) {
      return jsonError(error);
    }
  },
);

server.registerTool(
  "json_validate",
  {
    title: "Validate JSON",
    description:
      "Check whether text is valid JSON. Reports the top-level type and size when valid, or the error with line and column when not.",
    inputSchema: {
      json: z.string().describe("The JSON text to validate."),
    },
  },
  async ({ json }) => {
    const result = validateJson(json);
    if (!result.valid) {
      const where =
        result.line !== null && result.line !== undefined
          ? ` at line ${result.line}, column ${result.column}`
          : "";
      return {
        content: [
          {
            type: "text" as const,
            text: `Invalid JSON${where}: ${result.error}`,
          },
        ],
      };
    }
    const size =
      result.size !== undefined
        ? result.type === "array"
          ? `, ${result.size} item(s)`
          : `, ${result.size} key(s)`
        : "";
    return {
      content: [
        {
          type: "text" as const,
          text: `Valid JSON: top-level ${result.type}${size}, ${result.length} character(s).`,
        },
      ],
    };
  },
);

server.registerTool(
  "json_minify",
  {
    title: "Minify JSON",
    description: "Remove all insignificant whitespace from JSON text.",
    inputSchema: {
      json: z.string().describe("The JSON text to minify."),
    },
  },
  async ({ json }) => {
    try {
      return { content: [{ type: "text" as const, text: minifyJson(json) }] };
    } catch (error) {
      return jsonError(error);
    }
  },
);

function encodingError(error: unknown) {
  const text =
    error instanceof EncodingError
      ? error.message
      : `Encoding error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

server.registerTool(
  "base64_encode",
  {
    title: "Base64 encode",
    description:
      "Encode UTF-8 text as Base64. Optionally use the URL-safe alphabet without padding.",
    inputSchema: {
      text: z.string().describe("The text to encode."),
      urlSafe: z
        .boolean()
        .default(false)
        .describe(
          "Use '-' and '_' instead of '+' and '/', and omit '=' padding.",
        ),
    },
  },
  async ({ text, urlSafe }) => ({
    content: [{ type: "text" as const, text: encodeBase64(text, { urlSafe }) }],
  }),
);

server.registerTool(
  "base64_decode",
  {
    title: "Base64 decode",
    description:
      "Decode Base64 (standard or URL-safe, with or without padding) back to UTF-8 text.",
    inputSchema: {
      text: z.string().describe("The Base64 text to decode."),
    },
  },
  async ({ text }) => {
    try {
      return { content: [{ type: "text" as const, text: decodeBase64(text) }] };
    } catch (error) {
      return encodingError(error);
    }
  },
);

server.registerTool(
  "url_encode",
  {
    title: "URL encode",
    description:
      "Percent-encode text for a URL. By default encodes a single URI component (including '/', '?', '&' and '='); set component to false to encode a whole URI while keeping its structure.",
    inputSchema: {
      text: z.string().describe("The text to encode."),
      component: z
        .boolean()
        .default(true)
        .describe(
          "Encode as a URI component (true) or as a whole URI (false).",
        ),
    },
  },
  async ({ text, component }) => {
    try {
      return {
        content: [{ type: "text" as const, text: encodeUrl(text, { component }) }],
      };
    } catch (error) {
      return encodingError(error);
    }
  },
);

server.registerTool(
  "url_decode",
  {
    title: "URL decode",
    description:
      "Decode percent-encoded URL text. Optionally treat '+' as a space, as in form-encoded query strings.",
    inputSchema: {
      text: z.string().describe("The percent-encoded text to decode."),
      component: z
        .boolean()
        .default(true)
        .describe(
          "Decode as a URI component (true) or as a whole URI (false, leaving escapes for reserved characters untouched).",
        ),
      plusAsSpace: z
        .boolean()
        .default(false)
        .describe("Treat '+' as a space (form-encoded query strings)."),
    },
  },
  async ({ text, component, plusAsSpace }) => {
    try {
      return {
        content: [
          {
            type: "text" as const,
            text: decodeUrl(text, { component, plusAsSpace }),
          },
        ],
      };
    } catch (error) {
      return encodingError(error);
    }
  },
);

function jwtError(error: unknown) {
  const text =
    error instanceof JwtError
      ? error.message
      : `JWT error: ${error instanceof Error ? error.message : String(error)}`;
  return { content: [{ type: "text" as const, text }], isError: true };
}

server.registerTool(
  "jwt_decode",
  {
    title: "Decode JWT",
    description:
      "Decode a JSON Web Token into its header, payload and signature segment. Decoding only: the signature is NOT verified, so the claims must not be trusted without verification. An optional 'Bearer ' prefix is accepted.",
    inputSchema: {
      token: z.string().describe("The JWT to decode (header.payload.signature)."),
    },
  },
  async ({ token }) => {
    try {
      return {
        content: [{ type: "text" as const, text: formatDecodedJwt(decodeJwt(token)) }],
      };
    } catch (error) {
      return jwtError(error);
    }
  },
);

server.registerTool(
  "jwt_inspect",
  {
    title: "Inspect JWT",
    description:
      "Decode a JWT and inspect it: explains the standard claims (iss, sub, aud, iat, nbf, exp) with human-readable times and warns about problems such as an expired token, alg 'none', a missing expiry or an unusually long lifetime. The signature is NOT verified.",
    inputSchema: {
      token: z.string().describe("The JWT to inspect (header.payload.signature)."),
    },
  },
  async ({ token }) => {
    try {
      return {
        content: [
          { type: "text" as const, text: formatJwtInspection(inspectJwt(token)) },
        ],
      };
    } catch (error) {
      return jwtError(error);
    }
  },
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
