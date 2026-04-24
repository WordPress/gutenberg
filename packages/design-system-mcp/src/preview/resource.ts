/**
 * Preview HTML resource.
 *
 * Registers a single static MCP Apps resource at
 * `ui://wordpress-design-system/preview`. The host loads it once per
 * conversation and keeps it mounted as a sandboxed iframe; the composition
 * passed to `preview_composition` flows to the iframe over the MCP Apps
 * bridge (`ontoolinput`), not through the URI.
 *
 * The served HTML inlines the pre-built shell JS and CSS so the resource is
 * self-contained and needs no further network access from inside the iframe.
 * Shell artifacts are loaded from disk once per process and cached in memory.
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { McpServer } from '@modelcontextprotocol/server';

/**
 * Published by the MCP Apps specification (SEP-1865). Identifies the resource
 * content as an MCP App UI payload so capable hosts know to mount it in a
 * sandboxed iframe instead of rendering it as plain HTML.
 *
 * @see https://github.com/modelcontextprotocol/ext-apps
 */
export const RESOURCE_MIME_TYPE = 'text/html;profile=mcp-app';

const __dirname = dirname( fileURLToPath( import.meta.url ) );

const SHELL_JS_PATH = resolve(
	__dirname,
	'..',
	'..',
	'build-preview',
	'shell.js'
);
const SHELL_CSS_PATH = resolve(
	__dirname,
	'..',
	'..',
	'build-preview',
	'shell.css'
);

export const PREVIEW_RESOURCE_URI = 'ui://wordpress-design-system/preview';

let cachedHtml: string | null = null;

/**
 * Escape a string for safe inclusion in an HTML `<script>` body. The only
 * sequence a browser treats specially inside a script element is the literal
 * `</script` closing tag; we also guard against `<!--` / `-->` to avoid
 * confusing legacy HTML comment parsing.
 *
 * @param text - The text to escape.
 * @return Escaped text.
 */
function escapeScript( text: string ): string {
	return text
		.replace( /<\/(script)/gi, '<\\/$1' )
		.replace( /<!--/g, '<\\!--' )
		.replace( /-->/g, '--\\>' );
}

/**
 * Build (and cache) the full preview HTML document by inlining the shell JS
 * and CSS from `build-preview/`.
 *
 * @return A complete HTML document string.
 */
function buildPreviewHtml(): string {
	if ( cachedHtml ) {
		return cachedHtml;
	}
	const js = readFileSync( SHELL_JS_PATH, 'utf8' );
	const css = readFileSync( SHELL_CSS_PATH, 'utf8' );

	cachedHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>WordPress Design System Preview</title>
<style>
html, body { margin: 0; padding: 0; background: var(--wpds-color-bg-surface-primary, #fff); }
body { padding: var(--wpds-dimension-padding-lg, 16px); font-family: var(--wpds-typography-font-family-body, -apple-system, system-ui, sans-serif); color: var(--wpds-color-fg-content-neutral, #1e1e1e); }
#root { display: contents; }
.wpds-preview-empty { color: #757575; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
.wpds-preview-error { padding: 12px 16px; background: #fef1f1; border: 1px solid #d63638; border-radius: 4px; color: #8b1a1a; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; white-space: pre-wrap; }
</style>
<style>${ css }</style>
</head>
<body>
<div id="root"></div>
<script>${ escapeScript( js ) }</script>
</body>
</html>`;
	return cachedHtml;
}

/**
 * Register the static `ui://wordpress-design-system/preview` resource on the
 * MCP server. The `preview_composition` tool references it via
 * `_meta.ui.resourceUri`; MCP Apps-capable hosts will mount the HTML in a
 * sandboxed iframe when the tool is called.
 *
 * @param server - The MCP server instance.
 */
export function registerPreviewResource( server: McpServer ): void {
	server.registerResource(
		'Design System Preview',
		PREVIEW_RESOURCE_URI,
		{
			description:
				'Interactive preview surface for preview_composition. Renders a sandboxed iframe that receives the composition JSON over the MCP Apps bridge.',
			mimeType: RESOURCE_MIME_TYPE,
		},
		async () => ( {
			contents: [
				{
					uri: PREVIEW_RESOURCE_URI,
					mimeType: RESOURCE_MIME_TYPE,
					text: buildPreviewHtml(),
				},
			],
		} )
	);
}
