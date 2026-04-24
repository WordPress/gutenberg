# WordPress Design System MCP

<div class="callout callout-alert">
This package is still experimental. “Experimental” means this is an early implementation subject to drastic and breaking changes.
</div>

An [MCP (Model Context Protocol)](https://modelcontextprotocol.io/) server for the WordPress Design System. Provides AI coding agents with component documentation, prop definitions, usage examples, and design tokens.

## Setup

### Claude Code

```bash
claude mcp add wordpress-design-system -- npx -y --ignore-scripts --min-release-age=2 @wordpress/design-system-mcp@latest
```

### Cursor

[![Install MCP Server](https://cursor.com/deeplink/mcp-install-dark.svg)](https://cursor.com/en-US/install-mcp?name=wordpress-design-system&config=eyJjb21tYW5kIjoibnB4IC15IC0taWdub3JlLXNjcmlwdHMgLS1taW4tcmVsZWFzZS1hZ2U9MiBAd29yZHByZXNzL2Rlc2lnbi1zeXN0ZW0tbWNwQGxhdGVzdCJ9)

Install link: [cursor://anysphere.cursor-deeplink/mcp/install?name=wordpress-design-system&config=eyJjb21tYW5kIjoibnB4IC15IC0taWdub3JlLXNjcmlwdHMgLS1taW4tcmVsZWFzZS1hZ2U9MiBAd29yZHByZXNzL2Rlc2lnbi1zeXN0ZW0tbWNwQGxhdGVzdCJ9](cursor://anysphere.cursor-deeplink/mcp/install?name=wordpress-design-system&config=eyJjb21tYW5kIjoibnB4IC15IC0taWdub3JlLXNjcmlwdHMgLS1taW4tcmVsZWFzZS1hZ2U9MiBAd29yZHByZXNzL2Rlc2lnbi1zeXN0ZW0tbWNwQGxhdGVzdCJ9)

### Other (Claude Desktop, VS Code)

Add to your MCP client configuration (`mcp.json` or equivalent):

```json
{
	"mcpServers": {
		"wordpress-design-system": {
			"command": "npx",
			"args": [
				"-y",
				"--ignore-scripts",
				"--min-release-age=2",
				"@wordpress/design-system-mcp@latest"
			]
		}
	}
}
```

## Preview bundle

The `preview_composition` tool renders live components inside an MCP client by binding a static [MCP Apps](https://github.com/modelcontextprotocol/ext-apps) resource at `ui://wordpress-design-system/preview` via the tool's `_meta.ui.resourceUri`. Capable hosts (Claude Desktop, Claude Code, ChatGPT Apps, VS Code, etc.) mount it in a sandboxed iframe and pipe each call's composition JSON to the iframe over the MCP Apps bridge — the tool's wire response itself stays a few hundred bytes.

The iframe payload is a pre-built shell shipped under `build-preview/shell.js` + `shell.css`. The JS inlines React, `@wordpress/ui`, `@wordpress/components`, and the MCP Apps SDK; the CSS inlines the design tokens and the `@wordpress/components` stylesheet.

The bundle is produced by `bin/build-preview.mjs`:

- `npm run build:preview` — build it manually (during development).
- `prepack` — runs automatically before `npm pack` / `npm publish`, so published tarballs always include fresh artifacts.

**Build ordering.** The script resolves dependencies from each package's `build-module/` (and `@wordpress/components`' `build-style/style.css`) output, so it must run **after** the full monorepo build has produced those outputs. `prepack` satisfies this naturally because publishes happen after `npm run build`; during development, run `npm run build` first (or at least build the relevant workspaces) before invoking `npm run build:preview`.

The `@wordpress/ui`, `@wordpress/components`, `@wordpress/theme`, and `@modelcontextprotocol/ext-apps` packages are declared as `devDependencies` — they're required at build time but are fully inlined into the preview artifacts, so installed consumers of this MCP server never pull them into their own `node_modules`.

## Contributing to this package

This is an individual package that's part of the Gutenberg project. The project is organized as a monorepo. It's made up of multiple self-contained software packages, each with a specific purpose. The packages in this monorepo are published to [npm](https://www.npmjs.com/org/wordpress) and used by [WordPress](https://make.wordpress.org/core/) as well as by the broader JavaScript ecosystem.

To find out more about contributing to this package or Gutenberg as a whole, please read the project's main [contributor guide](https://github.com/WordPress/gutenberg/tree/HEAD/CONTRIBUTING.md).
