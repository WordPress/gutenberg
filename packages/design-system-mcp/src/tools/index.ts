import type { McpServer } from '@modelcontextprotocol/server';
import type { Data } from '../data.ts';
import { register as getComponents } from './get-components.ts';
import { register as getComponentDetails } from './get-component-details.ts';
import { register as getDesignTokens } from './get-design-tokens.ts';
import { register as getPatterns } from './get-patterns.ts';
import { register as getPatternDetails } from './get-pattern-details.ts';

/**
 * Register all MCP tools on the server.
 *
 * @param server - The MCP server instance.
 * @param data   - The source of design system data.
 */
export function registerTools( server: McpServer, data: Data ): void {
	getComponents( server, data );
	getComponentDetails( server, data );
	getDesignTokens( server, data );
	getPatterns( server, data );
	getPatternDetails( server, data );
}
