import{n as e}from"./rolldown-runtime-DDVpxlJp.js";import{g as t,l as n,u as r}from"./blocks-CAVQHx5g.js";import{t as i}from"./jsx-runtime-tVL-isdW.js";import{i as a,r as o}from"./react-DDEdEgBd.js";var s;function init_README(){return(init_README=e((()=>{s=`# WordPress Design System MCP Server

<p class="callout callout-alert">
The Design System MCP server is still experimental. “Experimental” means this is an early implementation subject to drastic and breaking changes.
</p>

An [MCP (Model Context Protocol)](https://modelcontextprotocol.io/) server for the WordPress Design System. Provides AI agents with component documentation, usage examples, and design tokens.

By using the MCP server, you can be confident that your AI agents are correctly following the latest design system guidance when asking questions like:

- Which components should be used for a given interaction or user interface, like a button or a dropdown
- How to implement those components in code, following sample code from the design system documentation
- How to implement new components following the design system styling standards with design tokens
- How to compose those components into an interaction, following the design system patterns, like confirming a destructive action or wording an error message

Without the MCP server, an AI agent may produce a functional and convincing result, but there's a higher risk that its resources are out-of-date or inaccurate, and it may try to use components which are no longer recommended for use. Since AI agents are unable to read [the WordPress Gutenberg Storybook documentation](https://wordpress.github.io/gutenberg/), the MCP server provides an alternative, machine-readable interface to that same information.

## Setup

### Claude Code

\`\`\`bash
claude mcp add wordpress-design-system -- npx -y --ignore-scripts --min-release-age=2 @wordpress/design-system-mcp@latest
\`\`\`

### OpenAI Codex

The [Codex CLI](https://developers.openai.com/codex/cli) must be installed first.

\`\`\`bash
codex mcp add wordpress-design-system -- npx -y --ignore-scripts --min-release-age=2 @wordpress/design-system-mcp@latest
\`\`\`

### Cursor

[![Install MCP Server](https://cursor.com/deeplink/mcp-install-dark.svg)](https://cursor.com/en-US/install-mcp?name=wordpress-design-system&config=eyJjb21tYW5kIjoibnB4IC15IC0taWdub3JlLXNjcmlwdHMgLS1taW4tcmVsZWFzZS1hZ2U9MiBAd29yZHByZXNzL2Rlc2lnbi1zeXN0ZW0tbWNwQGxhdGVzdCJ9)

### Other (Claude Desktop, VS Code)

Add to your MCP client configuration (\`mcp.json\` or equivalent):

\`\`\`json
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
\`\`\`

Configuration instructions for common clients:

- [VSCode](https://code.visualstudio.com/docs/agent-customization/mcp-servers#_configure-the-mcpjson-file)
- [Claude Desktop](https://modelcontextprotocol.io/docs/develop/connect-local-servers#installing-the-filesystem-server)
    - This guide is for the "filesystem" server, but you can substitute the \`mcpServers\` entry from the snippet above and the rest of the instructions still apply.

## Importing the package

Most people only need the setup instructions above. To embed the server in your own tooling, install the \`@wordpress/design-system-mcp\` package from npm:

\`\`\`bash
npm install @wordpress/design-system-mcp
\`\`\`

The package is ESM-only and requires Node.js 22.13.0 or newer. It exports \`createServer\`, which returns a ready-to-connect MCP server, and the \`parseComponents\` and \`parseComponentDetail\` helpers. TypeScript consumers that import the package require TypeScript 5 or newer.

## Contributing

The Design System MCP server is published as the \`@wordpress/design-system-mcp\` package, an individual package that's part of the [Gutenberg project](https://github.com/WordPress/gutenberg). The project is organized as a monorepo. It's made up of multiple self-contained software packages, each with a specific purpose. The packages in this monorepo are published to [npm](https://www.npmjs.com/org/wordpress) and used by [WordPress](https://make.wordpress.org/core/) as well as by the broader JavaScript ecosystem.

To find out more about contributing to the Design System MCP server or Gutenberg as a whole, please read the project's main [contributor guide](https://github.com/WordPress/gutenberg/tree/HEAD/CONTRIBUTING.md).

To run and test your local copy of the server in an MCP client, read the package's [contributing information](https://github.com/WordPress/gutenberg/tree/HEAD/packages/design-system-mcp/CONTRIBUTING.md).
`})))()}function _createMdxContent(e){return(0,c.jsxs)(c.Fragment,{children:[(0,c.jsx)(r,{title:`Design System/Using with AI`}),`
`,(0,c.jsx)(n,{children:s})]})}function MDXContent(e={}){let{wrapper:t}={...a(),...e.components};return t?(0,c.jsx)(t,{...e,children:(0,c.jsx)(_createMdxContent,{...e})}):_createMdxContent(e)}var c;function init_mcp(){return(init_mcp=e((()=>{c=i(),o(),t(),init_README()})))()}init_mcp();export{MDXContent as default};