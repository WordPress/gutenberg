import type { McpServer } from '@modelcontextprotocol/server';
import type { Data } from '../data.ts';
import { formatComponents } from '../format.ts';

/**
 * Register the get_components tool.
 *
 * @param server - The MCP server instance.
 * @param data   - The source of design system data.
 */
export function register( server: McpServer, data: Data ): void {
	server.registerTool(
		'get_components',
		{
			title: 'Get Components',
			description:
				'Get a list of all available WordPress Design System components with their package names and descriptions.',
			annotations: {
				readOnlyHint: true,
			},
		},
		async () => {
			const components = await data.getComponents();
			return {
				content: [
					{
						type: 'text',
						text: formatComponents( components ),
					},
				],
			};
		}
	);
}
