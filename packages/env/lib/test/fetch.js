import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
const require = createRequire( import.meta.url );
const AdmZip = require( 'adm-zip' );
const { requestURL } = require( '../fetch' );
const { downloadZipSource } = require( '../download-sources' );
let server;
let otherServer;
let base;
let auth;

beforeAll( async () => {
	const zip = new AdmZip();
	zip.addFile( 'plugin/file.txt', Buffer.from( 'content' ) );
	const data = zip.toBuffer();
	otherServer = createServer( ( request, response ) => {
		auth = request.headers.authorization;
		response.end( data );
	} );
	await new Promise( ( resolve ) =>
		otherServer.listen( 0, '127.0.0.1', resolve )
	);
	server = createServer( ( request, response ) => {
		if ( request.url === '/redirect.zip' ) {
			response.writeHead( 302, {
				location: '/plugin.zip',
			} );
			response.end();
		} else if ( request.url === '/data.zip' ) {
			response.writeHead( 302, { location: 'data:text/plain,test' } );
			response.end();
		} else if ( request.url === '/cross.zip' ) {
			response.writeHead( 302, {
				location: `http://127.0.0.1:${ otherServer.address().port }/plugin.zip`,
			} );
			response.end();
		} else if ( request.url === '/userinfo.zip' ) {
			response.writeHead( 302, {
				location: `http://user:secret@127.0.0.1:${
					server.address().port
				}/plugin.zip`,
			} );
			response.end();
		} else if ( request.url === '/loop.zip' ) {
			response.writeHead( 302, { location: '/loop.zip' } );
			response.end();
		} else if ( request.url === '/plugin.zip' ) {
			auth = request.headers.authorization;
			response.writeHead( 200, { 'content-length': data.length } );
			response.end( data );
		} else {
			response.writeHead( 404 );
			response.end();
		}
	} );
	await new Promise( ( resolve ) =>
		server.listen( 0, '127.0.0.1', resolve )
	);
	base = `http://127.0.0.1:${ server.address().port }`;
} );

afterAll( async () => {
	await new Promise( ( resolve ) => server.close( resolve ) );
	await new Promise( ( resolve ) => otherServer.close( resolve ) );
} );

describe( 'ZIP downloads', () => {
	it( 'keeps credentials on a same-origin redirect and reports progress', async () => {
		const root = await mkdtemp( path.join( tmpdir(), 'wp-env-fetch-' ) );
		const progress = [];
		try {
			await downloadZipSource(
				{
					url:
						base.replace( 'http://', 'http://user:pass@' ) +
						'/redirect.zip',
					path: path.join( root, 'plugin' ),
				},
				{
					onProgress: ( value ) => progress.push( value ),
					debug: false,
				}
			);
			expect( auth ).toBe(
				`Basic ${ Buffer.from( 'user:pass' ).toString( 'base64' ) }`
			);
			expect(
				await readFile(
					path.join( root, 'plugin', 'file.txt' ),
					'utf8'
				)
			).toBe( 'content' );
			expect( progress[ 0 ] ).toBe( 0 );
			expect( progress.at( -1 ) ).toBe( 1 );
		} finally {
			await rm( root, { recursive: true, force: true } );
		}
	} );
	it( 'rejects HTTP errors without exposing credentials', async () => {
		const root = await mkdtemp( path.join( tmpdir(), 'wp-env-fetch-' ) );
		try {
			await expect(
				downloadZipSource(
					{
						url:
							base.replace( 'http://', 'http://user:secret@' ) +
							'/missing.zip',
						path: path.join( root, 'plugin' ),
					},
					{ onProgress: () => {}, debug: false }
				)
			).rejects.toThrow( 'Download failed: HTTP 404' );
		} finally {
			await rm( root, { recursive: true, force: true } );
		}
	} );
	it( 'rejects redirects to non-HTTP protocols', async () => {
		await expect( requestURL( base + '/data.zip' ) ).rejects.toThrow(
			'Unsupported URL protocol.'
		);
	} );
	it( 'rejects redirects to URLs with credentials', async () => {
		const request = requestURL( base + '/userinfo.zip' );
		await expect( request ).rejects.toThrow(
			'Redirect URL includes credentials.'
		);
		await expect( request ).rejects.not.toThrow( 'secret' );
	} );
	it( 'stops after 10 redirects', async () => {
		await expect( requestURL( base + '/loop.zip' ) ).rejects.toThrow(
			'Too many redirects.'
		);
	} );
	it( 'names the host and keeps the code on network errors', async () => {
		const closed = createServer();
		await new Promise( ( resolve ) =>
			closed.listen( 0, '127.0.0.1', resolve )
		);
		const host = `127.0.0.1:${ closed.address().port }`;
		await new Promise( ( resolve ) => closed.close( resolve ) );
		await expect(
			requestURL( `http://user:secret@${ host }/plugin.zip` )
		).rejects.toMatchObject( {
			message: `Network request failed: ${ host }`,
			code: 'ECONNREFUSED',
		} );
	} );
	it( 'rejects malformed credentials without exposing them', async () => {
		const request = requestURL(
			base.replace( 'http://', 'http://user:secret%zz@' ) + '/plugin.zip'
		);
		await expect( request ).rejects.toThrow(
			'Invalid credentials in download URL.'
		);
		await expect( request ).rejects.not.toThrow( 'secret' );
	} );
	it( 'drops credentials on a cross-origin redirect', async () => {
		const response = await requestURL(
			base.replace( 'http://', 'http://user:pass@' ) + '/cross.zip'
		);
		response.resume();
		expect( auth ).toBeUndefined();
	} );
} );
