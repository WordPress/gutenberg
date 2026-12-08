import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
const require = createRequire( import.meta.url );
const AdmZip = require( 'adm-zip' );
const { downloadZipSource } = require( '../download-sources' );
let server;
let otherServer;
let base;
const requests = { server: [], otherServer: [] };

beforeAll( async () => {
	const zip = new AdmZip();
	zip.addFile( 'plugin/file.txt', Buffer.from( 'content' ) );
	const data = zip.toBuffer();
	otherServer = createServer( ( request, response ) => {
		requests.otherServer.push( request.headers );
		if ( request.url === '/missing.zip' ) {
			response.writeHead( 404 );
			response.end();
			return;
		}
		response.end( data );
	} );
	await new Promise( ( resolve ) =>
		otherServer.listen( 0, '127.0.0.1', resolve )
	);
	server = createServer( ( request, response ) => {
		requests.server.push( request.headers );
		if ( request.url === '/redirect.zip' ) {
			response.writeHead( 302, { location: '/plugin.zip' } );
			response.end();
		} else if ( request.url === '/credentials.zip' ) {
			response.writeHead( 302, {
				location: `http://user:pass@127.0.0.1:${ server.address().port }/plugin.zip`,
			} );
			response.end();
		} else if ( [ '/cross.zip', '/missing.zip' ].includes( request.url ) ) {
			const destination =
				request.url === '/cross.zip' ? '/plugin.zip' : '/missing.zip';
			response.writeHead( 302, {
				location: `http://127.0.0.1:${ otherServer.address().port }${ destination }`,
			} );
			response.end();
		} else if ( request.url === '/plugin.zip' ) {
			response.end( data );
		} else if ( request.url === '/compressed.zip' ) {
			response.writeHead( 200, { 'content-encoding': 'gzip' } );
			response.end( gzipSync( data ) );
		} else {
			response.writeHead( 404, { 'content-type': 'text/html' } );
			response.end( '<html><body>Not Found</body></html>' );
		}
	} );
	await new Promise( ( resolve ) =>
		server.listen( 0, '127.0.0.1', resolve )
	);
	base = `http://127.0.0.1:${ server.address().port }`;
} );

beforeEach( () => {
	requests.server = [];
	requests.otherServer = [];
} );

afterAll( async () => {
	await new Promise( ( resolve ) => server.close( resolve ) );
	await new Promise( ( resolve ) => otherServer.close( resolve ) );
} );

/**
 * Downloads a ZIP source and returns the content of its extracted file.
 *
 * @param {string} url ZIP URL.
 * @return {Promise<string>} Content of `file.txt`.
 */
async function download( url ) {
	const root = await mkdtemp( path.join( tmpdir(), 'wp-env-fetch-' ) );
	try {
		await downloadZipSource(
			{ url, path: path.join( root, 'plugin' ) },
			{ onProgress: () => {}, debug: false }
		);
		return await readFile(
			path.join( root, 'plugin', 'file.txt' ),
			'utf8'
		);
	} finally {
		await rm( root, { recursive: true, force: true } );
	}
}

describe( 'ZIP downloads', () => {
	it( 'advertises supported encodings and extracts a gzip-encoded ZIP', async () => {
		expect( await download( base + '/compressed.zip' ) ).toBe( 'content' );
		expect( requests.server[ 0 ][ 'accept-encoding' ] ).toBe(
			'gzip, deflate, br'
		);
	} );
	it( 'keeps credentials on a relative redirect', async () => {
		expect(
			await download(
				base.replace( 'http://', 'http://user:p%40ss@' ) +
					'/redirect.zip'
			)
		).toBe( 'content' );
		const authorization = `Basic ${ Buffer.from( 'user:p@ss' ).toString(
			'base64'
		) }`;
		expect(
			requests.server.map( ( headers ) => headers.authorization )
		).toEqual( [ authorization, authorization ] );
	} );
	it( 'rejects credentials supplied by a redirect', async () => {
		await expect( download( base + '/credentials.zip' ) ).rejects.toThrow(
			'Redirect URL includes credentials.'
		);
		expect( requests.server ).toHaveLength( 1 );
	} );
	it( 'drops credentials on a cross-origin redirect', async () => {
		expect(
			await download(
				base.replace( 'http://', 'http://user:pass@' ) + '/cross.zip'
			)
		).toBe( 'content' );
		expect( requests.otherServer[ 0 ].authorization ).toBeUndefined();
	} );
	it( 'reports the responding host and HTTP status after a redirect', async () => {
		await expect( download( base + '/missing.zip' ) ).rejects.toThrow(
			`Download failed: 127.0.0.1:${ otherServer.address().port }: HTTP 404`
		);
	} );
} );
