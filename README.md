# DevToolbox MCP

An [MCP](https://modelcontextprotocol.io) server that gives AI assistants the everyday developer utilities they usually have to guess at: JSON formatting, JWT decoding, hashing, UUIDs, cron expressions, regex testing, color conversion, text diffs, number tools, password tools, QR codes, Markdown tables, an HTTP status code reference, an IP and subnet calculator, a fake data generator, unit conversion and more.

Every tool runs locally and offline. No API keys, no network calls, no telemetry.

> **Status:** Day 21 of 30 — this project is being built in public, one roadmap day at a time. See [docs/ROADMAP.md](docs/ROADMAP.md) for the plan.

## Tools

| Tool | Description |
| --- | --- |
| `uuid_generate` | Generate 1–100 random version-4 UUIDs |
| `hash_text` | Hash text with MD5, SHA-1, SHA-256 or SHA-512 (hex digest) |
| `json_format` | Pretty-print JSON, with configurable indent and optional key sorting |
| `json_validate` | Validate JSON; reports top-level type/size or the error with line and column |
| `json_minify` | Remove all insignificant whitespace from JSON |
| `base64_encode` | Encode UTF-8 text as Base64 (optional URL-safe, no padding) |
| `base64_decode` | Decode Base64 (standard or URL-safe) back to UTF-8 text |
| `url_encode` | Percent-encode text for a URL (component or whole URI) |
| `url_decode` | Decode percent-encoded URL text (optional `+` as space) |
| `jwt_decode` | Decode a JWT header, payload and signature (no verification) |
| `jwt_inspect` | Inspect a JWT: claim times, expiry status and warnings (alg `none`, expired, no `exp`, long-lived) |
| `date_now` | Current time as Unix seconds/milliseconds, ISO 8601, RFC 2822 and in a chosen timezone |
| `timestamp_convert` | Convert Unix timestamps (seconds/ms/µs auto-detected) and ISO dates between formats and timezones |
| `date_add` | Add/subtract seconds to years from a date (calendar-aware months/years) |
| `date_diff` | Difference between two dates as a breakdown plus totals |
| `cron_explain` | Explain a cron expression in plain English, field by field (aliases, names, steps; warns if it can never run) |
| `cron_next` | Next run times of a cron expression in a chosen timezone |
| `regex_test` | Test a regex against text: every match with index and capture groups |
| `regex_replace` | Replace every regex match, with `$1` / `$<name>` references |
| `color_convert` | Convert a color between hex, RGB and HSL (alpha and basic CSS names supported) |
| `color_palette` | Complementary, analogous and triadic partners plus shade/tint ramps for a base color |
| `text_slugify` | Turn a title into a URL slug (accents folded, optional separator/length limit) |
| `text_convert_case` | Convert between camel, Pascal, snake, kebab, CONSTANT, Title, sentence, dot and path case |
| `text_word_count` | Words, unique words, characters, sentences, paragraphs and estimated reading time |
| `text_diff` | Line-by-line unified diff of two texts, with added/removed counts and ignore-case/whitespace options |
| `number_convert_base` | Convert integers between bases 2–36 (exact for huge integers, `0x`/`0b` prefixes accepted) |
| `number_format_bytes` | Format a byte count as a human-readable size, in both decimal (KB) and binary (KiB) units |
| `number_parse_bytes` | Parse a human-readable size like `1.5 GiB` or `500 MB` back into an exact byte count |
| `password_generate` | Generate cryptographically secure passwords (class/length options, entropy reported) |
| `password_strength` | Check password strength: entropy, 0–4 score, crack-time estimate and warnings |
| `qr_generate` | Generate a QR code for text or a URL as a standalone SVG (error correction, margin, size and colors configurable) |
| `markdown_table` | Generate a GitHub-flavoured Markdown table from headers and rows (per-column alignment, pipes/newlines escaped) |
| `markdown_table_from_csv` | Convert pasted CSV/TSV/semicolon/pipe-delimited text into a Markdown table (quoted fields handled) |
| `http_status_lookup` | Look up an HTTP status code: name, class, meaning, guidance, retryable/cacheable traits (unassigned codes explained too) |
| `http_status_search` | Search HTTP status codes by keyword and/or class (1xx–5xx) |
| `ip_subnet_calculate` | Subnet calculator for IPv4/IPv6 CIDR: network, broadcast/last, usable range, host counts, netmask/wildcard, private/public classification |
| `ip_in_subnet` | Check whether an IPv4/IPv6 address falls inside a CIDR subnet |
| `fake_person` | Generate invented people as JSON (example.* emails, fictional 555 phones; optional seed for reproducible output) |
| `fake_company` | Generate invented companies as JSON (industry, catchphrase, contacts; optional seed) |
| `fake_lorem` | Generate lorem ipsum placeholder text (paragraph/sentence counts, optional seed) |
| `unit_convert` | Convert between units of length, mass, volume, area, speed, temperature, time, pressure, energy, angle and data size (symbols or full names) |
| `unit_list` | List every supported unit with symbols, names and aliases, optionally per category |

## Resources

Besides tools, the server exposes its own tool catalog as MCP resources, generated from the registered tools so it never goes stale:

| Resource | Description |
| --- | --- |
| `devtoolbox://catalog` | All 42 tools with title, description and category, as JSON |
| `devtoolbox://catalog/markdown` | The same catalog as a Markdown table, grouped by category |
| `devtoolbox://server` | Server name, version, tool/prompt counts and category list, as JSON |
| `devtoolbox://tools/{name}` | One tool by name, e.g. `devtoolbox://tools/json_format` |
| `devtoolbox://categories/{category}` | Tools in one category, e.g. `devtoolbox://categories/json` or `.../categories/date-time` |

## Prompts

Ready-made prompt templates (in clients that surface MCP prompts, e.g. as slash commands) that steer the assistant to the right tools and a useful answer shape:

| Prompt | Description |
| --- | --- |
| `choose_devtoolbox_tool` | Pick the right DevToolbox tool(s) for a task from the catalog, then use them |
| `debug_jwt` | Inspect a JWT and explain its claims, expiry and warnings (signature is not verified) |
| `explain_cron_schedule` | Explain a cron expression and list its next runs in a timezone |
| `debug_json_payload` | Validate/format a JSON payload and pinpoint any syntax error or structure mismatch |
| `review_regex` | Test a regex against sample text and judge it against its goal |
| `generate_test_data` | Generate reproducible fake people, companies or lorem ipsum (seed supported) |
| `design_color_palette` | Build a palette around a base colour and assign roles to each colour |
| `investigate_subnet` | Calculate a subnet's range/hosts and optionally check an address against it |
| `compare_text_versions` | Diff two texts and summarise what actually changed beyond formatting |

More lands daily — configuration, environment variables and logging are next.

## Quick start

Requires Node.js 18 or newer.

```bash
git clone https://github.com/Hassaan2835/devtoolbox-mcp.git
cd devtoolbox-mcp
npm install
npm run build
npm start
```

The server speaks MCP over stdio by default, so it is meant to be launched by an MCP client rather than run interactively.

### Streamable HTTP

To serve MCP over Streamable HTTP instead (stateful sessions, one server instance per session):

```bash
npm run build
node dist/index.js --http        # or: TRANSPORT=http npm start
```

The MCP endpoint is `http://127.0.0.1:3000/mcp` and `GET /health` reports the live session count. Set `PORT` to change the port and `HOST` to change the bind address (localhost by default; only expose it beyond your machine behind your own auth/reverse proxy, as the tools themselves need no API keys).

### Claude Desktop

Add this to your `claude_desktop_config.json`, adjusting the path to where you cloned the repo:

```json
{
  "mcpServers": {
    "devtoolbox": {
      "command": "node",
      "args": ["/path/to/devtoolbox-mcp/dist/index.js"]
    }
  }
}
```

Restart Claude Desktop and ask it to generate a UUID or hash some text.

## Roadmap

The full 30-day plan lives in [docs/ROADMAP.md](docs/ROADMAP.md).

## License

[MIT](LICENSE)
