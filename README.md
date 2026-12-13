# DevToolbox MCP

An [MCP](https://modelcontextprotocol.io) server that gives AI assistants the everyday developer utilities they usually have to guess at: JSON formatting, JWT decoding, hashing, UUIDs, cron expressions, regex testing, color conversion, text diffs and more.

Every tool runs locally and offline. No API keys, no network calls, no telemetry.

> **Status:** Day 2 of 30 — this project is being built in public, one roadmap day at a time. See [docs/ROADMAP.md](docs/ROADMAP.md) for the plan.

## Tools

| Tool | Description |
| --- | --- |
| `uuid_generate` | Generate 1–100 random version-4 UUIDs |
| `hash_text` | Hash text with MD5, SHA-1, SHA-256 or SHA-512 (hex digest) |
| `json_format` | Pretty-print JSON, with configurable indent and optional key sorting |
| `json_validate` | Validate JSON; reports top-level type/size or the error with line and column |
| `json_minify` | Remove all insignificant whitespace from JSON |

More tools land daily — encoding, JWT, cron, regex, colors and beyond.

## Quick start

Requires Node.js 18 or newer.

```bash
git clone https://github.com/Hassaan2835/devtoolbox-mcp.git
cd devtoolbox-mcp
npm install
npm run build
npm start
```

The server speaks MCP over stdio, so it is meant to be launched by an MCP client rather than run interactively.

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
