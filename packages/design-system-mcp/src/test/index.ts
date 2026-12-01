import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

describe( 'createServer', () => {
	it( 'should load and create a server in a runtime without the Node.js process global', async () => {
		const entry = fileURLToPath(
			new URL( '../index.ts', import.meta.url )
		);
		const script = `
			delete globalThis.process;
			const { createServer } = await import( ${ JSON.stringify( entry ) } );
			console.log( typeof createServer().connect );
		`;

		// The `workerd` condition selects the SDK's shims for runtimes without
		// Node.js APIs.
		const { stdout } = await promisify( execFile )( process.execPath, [
			'--conditions=workerd',
			'--input-type=module',
			'--eval',
			script,
		] );

		expect( stdout ).toBe( 'function\n' );
	} );
} );
