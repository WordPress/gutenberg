# Contributing

This document describes how to run your local copy of the Design System MCP server, so that you can test your changes in an MCP client. For general information about contributing to Gutenberg, read the project's main [contributor guide](https://github.com/WordPress/gutenberg/tree/HEAD/CONTRIBUTING.md).

## Build the server

The server's entry point (`bin/design-system-mcp.mjs`) runs the built files of the package, not the source files. Run the build from the root of the repository before you connect a client:

```bash
npm run build
```

After you change the source files, build again, or run `npm run dev` to rebuild when files change. An MCP client starts the server once and keeps it running, so restart or reconnect the server in your client to load the new build.

## Connect an MCP client

Follow the [setup instructions](https://github.com/WordPress/gutenberg/tree/HEAD/packages/design-system-mcp/README.md#setup) in the README, but replace the `npx` command and its arguments with `node` and the absolute path to the local entry point. Use a different server name, such as `wordpress-design-system-local`, so that the local server does not replace the published server if you have it installed.

For example, run these commands from the root of the repository:

```bash
# Claude Code
claude mcp add wordpress-design-system-local -- node "$PWD/packages/design-system-mcp/bin/design-system-mcp.mjs"

# OpenAI Codex
codex mcp add wordpress-design-system-local -- node "$PWD/packages/design-system-mcp/bin/design-system-mcp.mjs"
```

For a client that uses a JSON configuration file:

```json
{
	"mcpServers": {
		"wordpress-design-system-local": {
			"command": "node",
			"args": [
				"/absolute/path/to/gutenberg/packages/design-system-mcp/bin/design-system-mcp.mjs"
			]
		}
	}
}
```

To make sure that the client uses the local server, ask a question that the server can answer, such as "Using the WordPress Design System, how do I show a confirmation before deleting an item?". The client shows which tools it calls.

When you are done, remove the local server from your client. For example, with Claude Code:

```bash
claude mcp remove wordpress-design-system-local
```

## Use the MCP Inspector

The [MCP Inspector](https://github.com/modelcontextprotocol/inspector) lets you call each tool directly with your own arguments, without an AI agent. This is useful to examine the exact output of a tool, or to test input validation. Run this command from the root of the repository to open the Inspector with the local server already configured:

```bash
npx -y --ignore-scripts --min-release-age=2 @modelcontextprotocol/inspector node packages/design-system-mcp/bin/design-system-mcp.mjs
```

## Use local documentation data

By default, the server gets its data from the published Storybook and from the `trunk` branch on GitHub. To test changes to the documentation of components or patterns before they are published, use environment variables to change where the server gets its data:

| Variable                  | Data          | Default                                                                                                |
| ------------------------- | ------------- | ------------------------------------------------------------------------------------------------------ |
| `COMPONENTS_MANIFEST_URL` | Components    | `https://wordpress.github.io/gutenberg/manifests/components.json`                                      |
| `DOCS_MANIFEST_URL`       | Patterns      | `https://wordpress.github.io/gutenberg/manifests/docs.json`                                            |
| `DESIGN_TOKENS_URL`       | Design tokens | `https://raw.githubusercontent.com/WordPress/gutenberg/refs/heads/trunk/packages/theme/docs/tokens.md` |

The server loads each value with `fetch`, so each value must be an HTTP URL, not a file path.

To use a local Storybook build, run these commands from the root of the repository:

1. Build Storybook. Only a production build includes the manifests, so `npm run storybook:dev` does not work for this.

    ```bash
    npm run storybook:build
    ```

2. Serve the build over HTTP. You can use any static file server, such as the one included with Python:

    ```bash
    python3 -m http.server 8000 --bind 127.0.0.1 --directory storybook/build
    ```

3. In a different terminal, connect your client with the environment variables. For example, with Claude Code:

    ```bash
    claude mcp add wordpress-design-system-local \
    	-e COMPONENTS_MANIFEST_URL=http://localhost:8000/manifests/components.json \
    	-e DOCS_MANIFEST_URL=http://localhost:8000/manifests/docs.json \
    	-- node "$PWD/packages/design-system-mcp/bin/design-system-mcp.mjs"
    ```

    For a client that uses a JSON configuration file, add the variables to an `env` object in the server's configuration. The MCP Inspector also accepts the variables with `-e`, before the server command:

    ```bash
    npx -y --ignore-scripts --min-release-age=2 @modelcontextprotocol/inspector \
    	-e COMPONENTS_MANIFEST_URL=http://localhost:8000/manifests/components.json \
    	-e DOCS_MANIFEST_URL=http://localhost:8000/manifests/docs.json \
    	node packages/design-system-mcp/bin/design-system-mcp.mjs
    ```

The server keeps the data in memory after it first loads it. After you build Storybook again, restart or reconnect the server in your client to load the new data.
