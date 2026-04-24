#!/usr/bin/env node

/**
 * Smoke-test for the preview_composition tool.
 *
 * Spawns the stdio MCP server as a subprocess, initializes, calls the tool
 * with a small composition, and separately reads the static preview resource
 * the tool advertises via `_meta.ui.resourceUri`. Writes the HTML to disk for
 * manual inspection. Intended as a dev tool, not part of the CI suite.
 */

import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname( fileURLToPath( import.meta.url ) );
const PACKAGE_ROOT = resolve( __dirname, '..' );

const SERVER_PATH = resolve( PACKAGE_ROOT, 'bin/design-system-mcp.mjs' );
const OUTPUT_HTML = resolve( PACKAGE_ROOT, 'build-preview/smoke.html' );

const composition = [
	'Stack',
	{ direction: 'column', gap: 'lg' },
	[ 'Text', null, 'WordPress Design System Preview' ],
	[
		'Stack',
		{ direction: 'row', gap: 'sm' },
		[ 'Button', { variant: 'primary' }, 'Primary' ],
		[ 'Button', { variant: 'secondary' }, 'Secondary' ],
		[ 'Badge', { intent: 'stable' }, 'Stable' ],
	],
	[
		'Card.Root',
		null,
		[
			'Card.Header',
			null,
			[ 'Card.Title', null, 'Compound component' ],
		],
		[
			'Card.Content',
			null,
			[ 'Text', null, 'Uses dotted names like Card.Root.' ],
		],
	],
];

// Additional cases the validator should exercise (composition above already
// covers the happy path for flat forwardRef components and compound dotted
// names — these smoke cases specifically target the common error paths).
const errorCases = [
	{
		label: 'bare compound name',
		composition: [ 'Card', null, 'should fail' ],
	},
	{
		label: 'dotted member on a flat component',
		composition: [ 'Stack.Root', null, 'should fail' ],
	},
];

const child = spawn( 'node', [ SERVER_PATH ], { stdio: [ 'pipe', 'pipe', 'inherit' ] } );
const rl = createInterface( { input: child.stdout } );

let nextId = 1;
const pending = new Map();

rl.on( 'line', ( line ) => {
	if ( ! line.trim() ) {
		return;
	}
	let msg;
	try {
		msg = JSON.parse( line );
	} catch {
		console.error( 'Non-JSON line from server:', line );
		return;
	}
	if ( msg.id !== undefined && pending.has( msg.id ) ) {
		const { resolve: r, reject: j } = pending.get( msg.id );
		pending.delete( msg.id );
		if ( msg.error ) {
			j( new Error( msg.error.message || JSON.stringify( msg.error ) ) );
		} else {
			r( msg.result );
		}
	}
} );

function send( method, params ) {
	const id = nextId++;
	const req = { jsonrpc: '2.0', id, method, params };
	child.stdin.write( JSON.stringify( req ) + '\n' );
	return new Promise( ( r, j ) => pending.set( id, { resolve: r, reject: j } ) );
}

try {
	await send( 'initialize', {
		protocolVersion: '2025-06-18',
		capabilities: {},
		clientInfo: { name: 'smoke', version: '0.0.0' },
	} );
	child.stdin.write(
		JSON.stringify( { jsonrpc: '2.0', method: 'notifications/initialized' } ) + '\n'
	);

	const toolsList = await send( 'tools/list', {} );
	const previewTool = ( toolsList.tools || [] ).find(
		( t ) => t.name === 'preview_composition'
	);
	if ( ! previewTool ) {
		throw new Error( 'preview_composition not listed in tools/list.' );
	}
	const resourceUri = previewTool._meta?.ui?.resourceUri;
	if ( ! resourceUri ) {
		throw new Error(
			'preview_composition tool is missing _meta.ui.resourceUri.'
		);
	}
	console.log( 'tool _meta.ui.resourceUri: ' + resourceUri );

	const toolResponseJson = await send( 'tools/call', {
		name: 'preview_composition',
		arguments: { composition },
	} );

	const content = toolResponseJson.content || [];
	const textBlock = content.find( ( c ) => c.type === 'text' );
	const linkBlock = content.find( ( c ) => c.type === 'resource_link' );

	const toolResponseBytes = JSON.stringify( toolResponseJson ).length;
	console.log( 'tool response bytes:       ' + toolResponseBytes );

	if ( ! linkBlock ) {
		throw new Error(
			'Tool response is missing a resource_link pointing at the preview UI.'
		);
	}
	if ( linkBlock.uri !== resourceUri ) {
		throw new Error(
			`resource_link URI (${ linkBlock.uri }) does not match _meta.ui.resourceUri (${ resourceUri }).`
		);
	}
	if ( toolResponseJson._meta?.ui?.resourceUri !== resourceUri ) {
		throw new Error(
			'Tool response _meta.ui.resourceUri does not match tool-definition URI.'
		);
	}

	const readResult = await send( 'resources/read', { uri: resourceUri } );
	const contents = readResult.contents || [];
	if ( ! contents[ 0 ] || ! contents[ 0 ].text ) {
		throw new Error( 'resources/read returned no text content.' );
	}
	const html = contents[ 0 ].text;
	writeFileSync( OUTPUT_HTML, html );

	console.log( 'resource mimeType:         ' + contents[ 0 ].mimeType );
	console.log( 'resource html bytes:       ' + html.length );
	console.log( 'wrote:                     ' + OUTPUT_HTML );
	if ( textBlock ) {
		console.log( '\n' + textBlock.text );
	}

	console.log( '\n--- error-path checks ---' );
	for ( const { label, composition: bad } of errorCases ) {
		const res = await send( 'tools/call', {
			name: 'preview_composition',
			arguments: { composition: bad },
		} );
		const errText =
			( res.content || [] ).find( ( c ) => c.type === 'text' )?.text ??
			'(no text)';
		const ok = res.isError === true;
		console.log(
			`${ ok ? 'PASS' : 'FAIL' }  ${ label }: ${ errText.split( '\n' )[ 0 ] }`
		);
	}
} catch ( err ) {
	console.error( 'Smoke test failed:', err );
	process.exitCode = 1;
} finally {
	child.kill();
}
