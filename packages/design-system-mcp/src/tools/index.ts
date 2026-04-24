import type { McpServer } from '@modelcontextprotocol/server';
import { registerPreviewResource } from '../preview/resource';
import { register as getComponents } from './get-components';
import { register as getComponentDetails } from './get-component-details';
import { register as getDesignTokens } from './get-design-tokens';
import { register as previewComposition } from './preview-composition';

/**
 * Register all MCP tools (and supporting resources) on the server.
 *
 * @param server - The MCP server instance.
 */
export function registerTools( server: McpServer ): void {
	getComponents( server );
	getComponentDetails( server );
	getDesignTokens( server );
	previewComposition( server );
	registerPreviewResource( server );
}
