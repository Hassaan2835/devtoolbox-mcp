import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

/**
 * MCP prompt templates: ready-made, user-invoked workflows that tell the
 * assistant which DevToolbox tools to use and how to present the result.
 *
 * Prompts are templates, not tools: they return messages for the model
 * rather than computing anything themselves, so every fact in the answer
 * still comes from a tool call. Argument values are always strings, as
 * the MCP prompt protocol requires.
 */

export interface PromptTemplateInfo {
  name: string;
  title: string;
  description: string;
  arguments: { name: string; description: string; required: boolean }[];
}

export const PROMPT_TEMPLATES: PromptTemplateInfo[] = [
  {
    name: "choose_devtoolbox_tool",
    title: "Choose a DevToolbox tool",
    description:
      "Pick the right DevToolbox tool(s) for a task from the catalog, then use them.",
    arguments: [
      { name: "task", description: "What you want to get done.", required: true },
    ],
  },
  {
    name: "debug_jwt",
    title: "Debug a JWT",
    description:
      "Inspect a JWT with jwt_inspect and explain its claims, expiry and warnings.",
    arguments: [
      { name: "token", description: "The JWT to inspect.", required: true },
      {
        name: "problem",
        description: "What is going wrong, e.g. 'API returns 401'.",
        required: false,
      },
    ],
  },
  {
    name: "explain_cron_schedule",
    title: "Explain a cron schedule",
    description:
      "Explain a cron expression and list its next runs in a timezone.",
    arguments: [
      { name: "expression", description: "The cron expression.", required: true },
      {
        name: "timeZone",
        description: "IANA timezone for next runs (default UTC).",
        required: false,
      },
    ],
  },
  {
    name: "debug_json_payload",
    title: "Debug a JSON payload",
    description:
      "Validate and format a JSON payload, pinpointing any syntax error.",
    arguments: [
      { name: "json", description: "The JSON text to check.", required: true },
      {
        name: "expected",
        description: "What the payload was expected to contain.",
        required: false,
      },
    ],
  },
  {
    name: "review_regex",
    title: "Review a regular expression",
    description:
      "Test a regex against sample text and explain what it matches and misses.",
    arguments: [
      { name: "pattern", description: "The regex pattern, without slashes.", required: true },
      { name: "sampleText", description: "Text to test the pattern against.", required: true },
      {
        name: "goal",
        description: "What the pattern is meant to match.",
        required: false,
      },
    ],
  },
  {
    name: "generate_test_data",
    title: "Generate test data",
    description:
      "Generate reproducible fake people, companies or lorem ipsum for tests and demos.",
    arguments: [
      {
        name: "kind",
        description: "people, companies or lorem.",
        required: true,
      },
      { name: "count", description: "How many records (default 5).", required: false },
      {
        name: "seed",
        description: "Optional seed so the data is reproducible.",
        required: false,
      },
      {
        name: "purpose",
        description: "What the data is for, e.g. 'seed a staging database'.",
        required: false,
      },
    ],
  },
  {
    name: "design_color_palette",
    title: "Design a colour palette",
    description:
      "Build a palette around a base colour and suggest how to use each colour.",
    arguments: [
      { name: "baseColor", description: "Base colour, e.g. #ff5733 or teal.", required: true },
      {
        name: "useCase",
        description: "Where the palette will be used, e.g. 'dashboard UI'.",
        required: false,
      },
    ],
  },
  {
    name: "investigate_subnet",
    title: "Investigate an IP subnet",
    description:
      "Calculate a subnet's range and usable hosts, and answer a question about it.",
    arguments: [
      { name: "cidr", description: "CIDR block, e.g. 192.168.1.0/24.", required: true },
      {
        name: "address",
        description: "Optional address to check for membership.",
        required: false,
      },
      {
        name: "question",
        description: "What you want to know about this subnet.",
        required: false,
      },
    ],
  },
  {
    name: "compare_text_versions",
    title: "Compare two text versions",
    description:
      "Diff two texts and summarise what actually changed, beyond formatting.",
    arguments: [
      { name: "original", description: "The original text.", required: true },
      { name: "changed", description: "The changed text.", required: true },
      {
        name: "focus",
        description: "What to pay attention to, e.g. 'config values'.",
        required: false,
      },
    ],
  },
];

export const PROMPT_NAMES: string[] = PROMPT_TEMPLATES.map((p) => p.name);

function userMessage(text: string) {
  return {
    messages: [
      {
        role: "user" as const,
        content: { type: "text" as const, text },
      },
    ],
  };
}

/** Trim an optional argument; empty or whitespace-only counts as absent. */
function present(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function buildChooseToolPrompt(task: string): string {
  return [
    `Task: ${task.trim()}`,
    "",
    "Use the DevToolbox MCP server for this:",
    "1. Read the devtoolbox://catalog resource (or devtoolbox://catalog/markdown) to see every available tool.",
    "2. Pick the tool or tools that fit the task. If none fits, say so plainly instead of guessing a result.",
    "3. Call the chosen tool(s) with the values from the task, asking me only for values that are genuinely missing.",
    "4. Show me the tool result and a one-line explanation of what it means.",
  ].join("\n");
}

export function buildDebugJwtPrompt(token: string, problem?: string): string {
  const lines = [
    "Help me debug this JSON Web Token.",
    "",
    `Token: ${token.trim()}`,
  ];
  const issue = present(problem);
  if (issue) lines.push(`Problem: ${issue}`);
  lines.push(
    "",
    "Steps:",
    "1. Call the jwt_inspect tool on the token. Do not decode it by hand.",
    "2. Explain the header and the standard claims (iss, sub, aud, iat, nbf, exp) in plain language, with times in a readable form.",
    "3. Call out every warning the tool reports (expired, alg 'none', missing exp, unusually long lifetime) and what each one means for my problem.",
    "4. Remember the signature is NOT verified by decoding: never tell me the token is trustworthy just because it decodes. If verification matters, tell me what I need to verify it (issuer keys/JWKS) instead.",
  );
  return lines.join("\n");
}

export function buildExplainCronPrompt(
  expression: string,
  timeZone?: string,
): string {
  const zone = present(timeZone) ?? "UTC";
  return [
    `Explain this cron schedule: ${expression.trim()}`,
    "",
    "Steps:",
    "1. Call cron_explain on the expression and summarise it in one plain-English sentence.",
    `2. Call cron_next with timeZone "${zone}" and list the next 5 runs.`,
    "3. Warn me about anything surprising: schedules that can never run, day-of-month/day-of-week interaction, or runs that fall on weekends or at night in that timezone.",
  ].join("\n");
}

export function buildDebugJsonPrompt(json: string, expected?: string): string {
  const lines = ["Help me debug this JSON payload.", "", "```json", json.trim(), "```"];
  const expectation = present(expected);
  if (expectation) lines.push("", `I expected: ${expectation}`);
  lines.push(
    "",
    "Steps:",
    "1. Call json_validate on the payload. If it is invalid, show me the exact line, column and error, point at the offending characters, and give me a corrected version.",
    "2. If it is valid, call json_format and show the formatted payload, then summarise its structure (top-level type, key fields and their types).",
    expectation
      ? "3. Compare the actual structure against what I expected and list every mismatch (missing, extra or differently-typed fields)."
      : "3. Flag anything that looks like a mistake: duplicated meaning under different keys, numbers stored as strings, or inconsistent casing.",
    "Do not invent fields or values that are not in the payload.",
  );
  return lines.join("\n");
}

export function buildReviewRegexPrompt(
  pattern: string,
  sampleText: string,
  goal?: string,
): string {
  const lines = [
    "Review this regular expression.",
    "",
    `Pattern: ${pattern.trim()}`,
    "Sample text:",
    "```",
    sampleText,
    "```",
  ];
  const intent = present(goal);
  if (intent) lines.push("", `It is meant to match: ${intent}`);
  lines.push(
    "",
    "Steps:",
    "1. Call regex_test with the pattern and sample text. Report every match with its capture groups; do not simulate matching by eye.",
    "2. Explain in plain language what each part of the pattern does.",
    intent
      ? "3. Judge it against the goal: what it matches that it should not, and what it misses. If it needs fixing, propose a corrected pattern and verify it with regex_test before showing it to me."
      : "3. Point out likely pitfalls: greediness, unescaped dots, missing anchors, or catastrophic-backtracking risk on long input.",
  );
  return lines.join("\n");
}

export function buildGenerateTestDataPrompt(
  kind: string,
  count?: string,
  seed?: string,
  purpose?: string,
): string {
  const lines = [
    `Generate fake ${kind.trim()} test data with the DevToolbox fake-data tools.`,
    "",
    `Count: ${present(count) ?? "5"}`,
  ];
  const seedValue = present(seed);
  lines.push(
    seedValue
      ? `Seed: ${seedValue} (pass it through so the data is reproducible).`
      : "Seed: pick one and tell me what it was, so I can regenerate the same data later.",
  );
  const use = present(purpose);
  if (use) lines.push(`Purpose: ${use}`);
  lines.push(
    "",
    "Use fake_person for people, fake_company for companies and fake_lorem for placeholder text. Present the result as JSON in a code block, ready to paste into a fixture or seed script. Remind me the data is invented (example.* emails, fictional phones) and must not be treated as real people or companies.",
  );
  return lines.join("\n");
}

export function buildDesignPalettePrompt(
  baseColor: string,
  useCase?: string,
): string {
  const lines = [
    `Design a colour palette around ${baseColor.trim()}.`,
    "",
    "Steps:",
    "1. Call color_convert on the base colour and report its hex, RGB and HSL forms.",
    "2. Call color_palette on it and show the complementary, analogous and triadic partners plus the shade and tint ramps as hex values.",
  ];
  const context = present(useCase);
  lines.push(
    context
      ? `3. For this use case (${context}), recommend which colour plays which role (primary, accent, background, text) and warn about any pairing with poor contrast.`
      : "3. Suggest which colour suits which role (primary, accent, background, text) and warn about any pairing with poor contrast.",
  );
  return lines.join("\n");
}

export function buildInvestigateSubnetPrompt(
  cidr: string,
  address?: string,
  question?: string,
): string {
  const lines = [`Investigate this IP subnet: ${cidr.trim()}`, ""];
  const addr = present(address);
  const ask = present(question);
  if (ask) lines.push(`My question: ${ask}`, "");
  lines.push(
    "Steps:",
    "1. Call ip_subnet_calculate on the CIDR block and report the network address, broadcast/last address, usable host range, total and usable address counts, and whether the range is private or public.",
  );
  if (addr) {
    lines.push(
      `2. Call ip_in_subnet to check whether ${addr} falls inside the subnet, and say clearly whether it does.`,
    );
  }
  lines.push(
    `${addr ? "3" : "2"}. Answer my question using only those tool results; if the subnet is too small or overlaps a private range I might already use, say so.`,
  );
  return lines.join("\n");
}

export function buildCompareTextsPrompt(
  original: string,
  changed: string,
  focus?: string,
): string {
  const lines = [
    "Compare these two versions of a text.",
    "",
    "Original:",
    "```",
    original,
    "```",
    "",
    "Changed:",
    "```",
    changed,
    "```",
    "",
    "Steps:",
    "1. Call text_diff on the two versions and show the unified diff.",
    "2. Summarise what actually changed in meaning, separately from whitespace or formatting noise. If the only differences are case or whitespace, re-run text_diff with ignoreCase/ignoreWhitespace to confirm and say so.",
  ];
  const attention = present(focus);
  if (attention) {
    lines.push(`3. Pay particular attention to: ${attention}.`);
  }
  return lines.join("\n");
}

const required = (description: string) => z.string().describe(description);
const optional = (description: string) =>
  z.string().optional().describe(description);

export function registerPromptTemplates(server: McpServer): void {
  server.registerPrompt(
    "choose_devtoolbox_tool",
    {
      title: "Choose a DevToolbox tool",
      description:
        "Pick the right DevToolbox tool(s) for a task from the catalog, then use them.",
      argsSchema: { task: required("What you want to get done.") },
    },
    async ({ task }) => userMessage(buildChooseToolPrompt(task)),
  );

  server.registerPrompt(
    "debug_jwt",
    {
      title: "Debug a JWT",
      description:
        "Inspect a JWT with jwt_inspect and explain its claims, expiry and warnings.",
      argsSchema: {
        token: required("The JWT to inspect."),
        problem: optional("What is going wrong, e.g. 'API returns 401'."),
      },
    },
    async ({ token, problem }) => userMessage(buildDebugJwtPrompt(token, problem)),
  );

  server.registerPrompt(
    "explain_cron_schedule",
    {
      title: "Explain a cron schedule",
      description:
        "Explain a cron expression and list its next runs in a timezone.",
      argsSchema: {
        expression: required("The cron expression."),
        timeZone: optional("IANA timezone for next runs (default UTC)."),
      },
    },
    async ({ expression, timeZone }) =>
      userMessage(buildExplainCronPrompt(expression, timeZone)),
  );

  server.registerPrompt(
    "debug_json_payload",
    {
      title: "Debug a JSON payload",
      description:
        "Validate and format a JSON payload, pinpointing any syntax error.",
      argsSchema: {
        json: required("The JSON text to check."),
        expected: optional("What the payload was expected to contain."),
      },
    },
    async ({ json, expected }) => userMessage(buildDebugJsonPrompt(json, expected)),
  );

  server.registerPrompt(
    "review_regex",
    {
      title: "Review a regular expression",
      description:
        "Test a regex against sample text and explain what it matches and misses.",
      argsSchema: {
        pattern: required("The regex pattern, without slashes."),
        sampleText: required("Text to test the pattern against."),
        goal: optional("What the pattern is meant to match."),
      },
    },
    async ({ pattern, sampleText, goal }) =>
      userMessage(buildReviewRegexPrompt(pattern, sampleText, goal)),
  );

  server.registerPrompt(
    "generate_test_data",
    {
      title: "Generate test data",
      description:
        "Generate reproducible fake people, companies or lorem ipsum for tests and demos.",
      argsSchema: {
        kind: required("people, companies or lorem."),
        count: optional("How many records (default 5)."),
        seed: optional("Optional seed so the data is reproducible."),
        purpose: optional("What the data is for, e.g. 'seed a staging database'."),
      },
    },
    async ({ kind, count, seed, purpose }) =>
      userMessage(buildGenerateTestDataPrompt(kind, count, seed, purpose)),
  );

  server.registerPrompt(
    "design_color_palette",
    {
      title: "Design a colour palette",
      description:
        "Build a palette around a base colour and suggest how to use each colour.",
      argsSchema: {
        baseColor: required("Base colour, e.g. #ff5733 or teal."),
        useCase: optional("Where the palette will be used, e.g. 'dashboard UI'."),
      },
    },
    async ({ baseColor, useCase }) =>
      userMessage(buildDesignPalettePrompt(baseColor, useCase)),
  );

  server.registerPrompt(
    "investigate_subnet",
    {
      title: "Investigate an IP subnet",
      description:
        "Calculate a subnet's range and usable hosts, and answer a question about it.",
      argsSchema: {
        cidr: required("CIDR block, e.g. 192.168.1.0/24."),
        address: optional("Optional address to check for membership."),
        question: optional("What you want to know about this subnet."),
      },
    },
    async ({ cidr, address, question }) =>
      userMessage(buildInvestigateSubnetPrompt(cidr, address, question)),
  );

  server.registerPrompt(
    "compare_text_versions",
    {
      title: "Compare two text versions",
      description:
        "Diff two texts and summarise what actually changed, beyond formatting.",
      argsSchema: {
        original: required("The original text."),
        changed: required("The changed text."),
        focus: optional("What to pay attention to, e.g. 'config values'."),
      },
    },
    async ({ original, changed, focus }) =>
      userMessage(buildCompareTextsPrompt(original, changed, focus)),
  );
}
