#!/usr/bin/env node

import { StdioServerTransport } from '@modelcontextprotocol/server';
import { createServer } from '@wordpress/design-system-mcp';

const transport = new StdioServerTransport();
const server = createServer( {
	componentsManifestUrl: process.env.COMPONENTS_MANIFEST_URL,
	designTokensUrl: process.env.DESIGN_TOKENS_URL,
	docsManifestUrl: process.env.DOCS_MANIFEST_URL,
} );

await server.connect( transport );
