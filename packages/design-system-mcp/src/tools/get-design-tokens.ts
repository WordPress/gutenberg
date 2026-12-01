import type { McpServer } from '@modelcontextprotocol/server';
import type { Data } from '../data.ts';

/**
 * Register the get_design_tokens tool.
 *
 * @param server - The MCP server instance.
 * @param data   - The source of design system data.
 */
export function register( server: McpServer, data: Data ): void {
	server.registerTool(
		'get_design_tokens',
		{
			title: 'Get Design Tokens',
			description:
				'Get the WordPress Design System design tokens reference (colors, spacing, typography, motion, etc.).',
			annotations: {
				readOnlyHint: true,
			},
		},
		async () => {
			const tokens = await data.getDesignTokens();
			return {
				content: [
					{
						type: 'text',
						text: tokens.content,
					},
				],
			};
		}
	);
}
