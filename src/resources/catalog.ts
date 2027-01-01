import {
  McpServer,
  ResourceTemplate,
} from "@modelcontextprotocol/sdk/server/mcp.js";

/**
 * MCP resources that expose a catalog of every registered tool.
 *
 * The catalog is built from the same name/title/description passed to
 * `registerTool` in src/index.ts, so it can never drift from the tools the
 * server actually offers: add a tool and it appears here automatically.
 *
 * Resources:
 *   devtoolbox://catalog               full catalog as JSON
 *   devtoolbox://catalog/markdown      full catalog as Markdown
 *   devtoolbox://server                server name, version and counts
 *   devtoolbox://tools/{name}          one tool, e.g. devtoolbox://tools/json_format
 *   devtoolbox://categories/{category} tools in one category, e.g. .../categories/json
 */

export interface ToolCatalogEntry {
  name: string;
  title: string;
  description: string;
  category: string;
}

export interface ServerInfo {
  name: string;
  version: string;
}

interface CategoryRule {
  category: string;
  prefixes: string[];
}

/** Category for each tool, matched by name prefix in order. */
const CATEGORY_RULES: CategoryRule[] = [
  { category: "Core", prefixes: ["uuid_", "hash_"] },
  { category: "JSON", prefixes: ["json_"] },
  { category: "Encoding", prefixes: ["base64_", "url_"] },
  { category: "JWT", prefixes: ["jwt_"] },
  { category: "Date & time", prefixes: ["date_", "timestamp_"] },
  { category: "Cron", prefixes: ["cron_"] },
  { category: "Regex", prefixes: ["regex_"] },
  { category: "Color", prefixes: ["color_"] },
  { category: "Text", prefixes: ["text_"] },
  { category: "Numbers", prefixes: ["number_"] },
  { category: "Passwords", prefixes: ["password_"] },
  { category: "QR codes", prefixes: ["qr_"] },
  { category: "Markdown", prefixes: ["markdown_"] },
  { category: "HTTP", prefixes: ["http_"] },
  { category: "Networking", prefixes: ["ip_"] },
  { category: "Fake data", prefixes: ["fake_"] },
  { category: "Units", prefixes: ["unit_"] },
];

export function categoryForTool(name: string): string {
  for (const rule of CATEGORY_RULES) {
    if (rule.prefixes.some((prefix) => name.startsWith(prefix))) {
      return rule.category;
    }
  }
  return "Other";
}

/** URI-safe slug for a category name, e.g. "Date & time" -> "date-time". */
export function categorySlug(category: string): string {
  return category
    .toLowerCase()
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export interface CatalogCategory {
  name: string;
  slug: string;
  uri: string;
  toolCount: number;
  tools: ToolCatalogEntry[];
}

export interface ToolCatalog {
  server: ServerInfo;
  toolCount: number;
  categories: CatalogCategory[];
  tools: (ToolCatalogEntry & { uri: string })[];
}

export function toolUri(name: string): string {
  return `devtoolbox://tools/${name}`;
}

export function categoryUri(category: string): string {
  return `devtoolbox://categories/${categorySlug(category)}`;
}

export function buildCatalog(
  entries: ToolCatalogEntry[],
  server: ServerInfo,
): ToolCatalog {
  const categories: CatalogCategory[] = [];
  for (const entry of entries) {
    let category = categories.find((c) => c.name === entry.category);
    if (!category) {
      category = {
        name: entry.category,
        slug: categorySlug(entry.category),
        uri: categoryUri(entry.category),
        toolCount: 0,
        tools: [],
      };
      categories.push(category);
    }
    category.tools.push(entry);
    category.toolCount = category.tools.length;
  }
  return {
    server,
    toolCount: entries.length,
    categories,
    tools: entries.map((entry) => ({ ...entry, uri: toolUri(entry.name) })),
  };
}

export function findTool(
  entries: ToolCatalogEntry[],
  name: string,
): ToolCatalogEntry | undefined {
  return entries.find((entry) => entry.name === name);
}

/** Match a category by slug ("date-time") or by display name, any case. */
export function findCategory(
  entries: ToolCatalogEntry[],
  server: ServerInfo,
  slugOrName: string,
): CatalogCategory | undefined {
  const wanted = slugOrName.trim().toLowerCase();
  return buildCatalog(entries, server).categories.find(
    (category) =>
      category.slug === wanted || category.name.toLowerCase() === wanted,
  );
}

export function formatCatalogMarkdown(catalog: ToolCatalog): string {
  const lines: string[] = [
    `# ${catalog.server.name} tool catalog`,
    "",
    `Version ${catalog.server.version} — ${catalog.toolCount} tools in ${catalog.categories.length} categories.`,
    "",
  ];
  for (const category of catalog.categories) {
    lines.push(`## ${category.name}`, "");
    lines.push("| Tool | Description |", "| --- | --- |");
    for (const tool of category.tools) {
      const description = tool.description.replace(/\|/g, "\\|");
      lines.push(`| \`${tool.name}\` | ${description} |`);
    }
    lines.push("");
  }
  return lines.join("\n").trimEnd() + "\n";
}

function jsonResource(uri: string, value: unknown) {
  return {
    contents: [
      {
        uri,
        mimeType: "application/json",
        text: JSON.stringify(value, null, 2) + "\n",
      },
    ],
  };
}

export function registerCatalogResources(
  server: McpServer,
  entries: ToolCatalogEntry[],
  info: ServerInfo,
  promptNames: string[] = [],
): void {
  server.registerResource(
    "tool-catalog",
    "devtoolbox://catalog",
    {
      title: "Tool catalog (JSON)",
      description:
        "Every DevToolbox tool with its title, description and category, as JSON.",
      mimeType: "application/json",
    },
    async (uri) => jsonResource(uri.href, buildCatalog(entries, info)),
  );

  server.registerResource(
    "tool-catalog-markdown",
    "devtoolbox://catalog/markdown",
    {
      title: "Tool catalog (Markdown)",
      description:
        "Every DevToolbox tool grouped by category as a Markdown table, ready to paste into docs.",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: formatCatalogMarkdown(buildCatalog(entries, info)),
        },
      ],
    }),
  );

  server.registerResource(
    "server-info",
    "devtoolbox://server",
    {
      title: "Server info",
      description:
        "DevToolbox server name, version, tool count and category list, as JSON.",
      mimeType: "application/json",
    },
    async (uri) => {
      const catalog = buildCatalog(entries, info);
      return jsonResource(uri.href, {
        ...info,
        toolCount: catalog.toolCount,
        promptCount: promptNames.length,
        prompts: promptNames,
        categories: catalog.categories.map((category) => ({
          name: category.name,
          slug: category.slug,
          uri: category.uri,
          toolCount: category.toolCount,
        })),
        resources: [
          "devtoolbox://catalog",
          "devtoolbox://catalog/markdown",
          "devtoolbox://server",
          "devtoolbox://tools/{name}",
          "devtoolbox://categories/{category}",
        ],
      });
    },
  );

  server.registerResource(
    "tool",
    new ResourceTemplate("devtoolbox://tools/{name}", {
      list: async () => ({
        resources: entries.map((entry) => ({
          uri: toolUri(entry.name),
          name: entry.name,
          title: entry.title,
          description: entry.description,
          mimeType: "application/json",
        })),
      }),
      complete: {
        name: async (value) =>
          entries
            .map((entry) => entry.name)
            .filter((name) => name.startsWith(value)),
      },
    }),
    {
      title: "Tool details",
      description:
        "Details for one tool by name, e.g. devtoolbox://tools/json_format.",
      mimeType: "application/json",
    },
    async (uri, variables) => {
      const name = String(variables.name ?? "");
      const tool = findTool(entries, name);
      if (!tool) {
        throw new Error(
          `Unknown tool "${name}". Available tools: ${entries
            .map((entry) => entry.name)
            .join(", ")}`,
        );
      }
      return jsonResource(uri.href, { ...tool, uri: toolUri(tool.name) });
    },
  );

  server.registerResource(
    "tool-category",
    new ResourceTemplate("devtoolbox://categories/{category}", {
      list: async () => ({
        resources: buildCatalog(entries, info).categories.map((category) => ({
          uri: category.uri,
          name: category.slug,
          title: `${category.name} tools`,
          description: `${category.toolCount} tool(s) in the ${category.name} category.`,
          mimeType: "application/json",
        })),
      }),
      complete: {
        category: async (value) =>
          buildCatalog(entries, info)
            .categories.map((category) => category.slug)
            .filter((slug) => slug.startsWith(value)),
      },
    }),
    {
      title: "Tools by category",
      description:
        "Tools in one category by slug, e.g. devtoolbox://categories/json or devtoolbox://categories/date-time.",
      mimeType: "application/json",
    },
    async (uri, variables) => {
      const slug = String(variables.category ?? "");
      const category = findCategory(entries, info, slug);
      if (!category) {
        const available = buildCatalog(entries, info)
          .categories.map((c) => c.slug)
          .join(", ");
        throw new Error(
          `Unknown category "${slug}". Available categories: ${available}`,
        );
      }
      return jsonResource(uri.href, category);
    },
  );
}
