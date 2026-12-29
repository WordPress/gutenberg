import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startRegistry } from '../lib/registry.mts';
import { summarizePackageTarball } from '../lib/tarball.mts';

const TOKEN = 'test-token';

/**
 * Builds a one-file ustar archive.
 *
 * @param {string} name    Entry path.
 * @param {string} content File content.
 * @param {number} mode    File mode.
 *
 * @return {Buffer} Gzipped archive.
 */
function tarball( name, content, mode = 0o644 ) {
	const header = Buffer.alloc( 512 );
	header.write( name, 0 );
	header.write( mode.toString( 8 ).padStart( 7, '0' ), 100 );
	header.write( content.length.toString( 8 ).padStart( 11, '0' ), 124 );
	header.write( '0', 156 );
	header.write( 'ustar', 257 );
	header.fill( ' ', 148, 156 );
	let sum = 0;
	for ( const byte of header ) {
		sum += byte;
	}
	header.write( sum.toString( 8 ).padStart( 6, '0' ) + '\0 ', 148 );
	const body = Buffer.alloc( Math.ceil( content.length / 512 ) * 512 );
	body.write( content );
	return zlib.gzipSync(
		Buffer.concat( [ header, body, Buffer.alloc( 1024 ) ] )
	);
}

describe( 'registry fixture', () => {
	let dir;
	let registry;
	const request = ( method, urlPath, body, auth = true ) =>
		fetch( registry.url + urlPath.replace( /^\//, '' ), {
			method,
			headers: {
				'content-type': 'application/json',
				...( auth && { authorization: `Bearer ${ TOKEN }` } ),
			},
			body: body === undefined ? undefined : JSON.stringify( body ),
		} );
	const publishBody = ( name, version, tag, gitHead ) => {
		const data = tarball(
			'package/package.json',
			JSON.stringify( { name, version } )
		);
		return {
			_id: name,
			name,
			'dist-tags': { [ tag ]: version },
			versions: {
				[ version ]: {
					name,
					version,
					gitHead,
					dist: {
						shasum: crypto
							.createHash( 'sha1' )
							.update( data )
							.digest( 'hex' ),
					},
				},
			},
			_attachments: {
				[ `${ name }-${ version }.tgz` ]: {
					data: data.toString( 'base64' ),
					length: data.length,
				},
			},
		};
	};

	beforeAll( async () => {
		dir = fs.mkdtempSync( path.join( os.tmpdir(), 'rehearsal-registry-' ) );
		const snapshot = path.join( dir, 'snapshot', 'packuments' );
		fs.mkdirSync( snapshot, { recursive: true } );
		fs.writeFileSync(
			path.join(
				snapshot,
				`${ encodeURIComponent( '@wordpress/a' ) }.json`
			),
			JSON.stringify( {
				name: '@wordpress/a',
				'dist-tags': { latest: '1.1.0', next: '1.2.0-next.0' },
				versions: {
					'1.0.0': {
						dist: {
							tarball:
								'https://registry.npmjs.org/@wordpress/a/-/a-1.0.0.tgz',
						},
					},
					'1.1.0': {},
					'1.2.0-next.0': {},
				},
				time: {
					'1.0.0': '2026-01-01T00:00:00.000Z',
					'1.1.0': '2026-06-01T00:00:00.000Z',
					'1.2.0-next.0': '2026-07-01T00:00:00.000Z',
				},
			} )
		);
		for ( const name of [ 'missing', '@wordpress/b' ] ) {
			fs.writeFileSync(
				path.join(
					snapshot,
					`${ encodeURIComponent( name ) }.json.404`
				),
				''
			);
		}
		registry = await startRegistry( {
			port: 0,
			stateDir: path.join( dir, 'state' ),
			snapshotDir: path.join( dir, 'snapshot' ),
			fixedTime: '2026-03-01T00:00:00Z',
			token: TOKEN,
			offline: true,
		} );
	} );

	afterAll( async () => {
		await registry?.close();
		fs.rmSync( dir, { recursive: true, force: true } );
	} );

	it( 'hides public versions published after the fixed time', async () => {
		const doc = await ( await request( 'GET', '/@wordpress%2fa' ) ).json();
		expect( Object.keys( doc.versions ) ).toEqual( [ '1.0.0' ] );
		expect( doc[ 'dist-tags' ] ).toEqual( { latest: '1.0.0' } );
		expect( doc.versions[ '1.0.0' ].dist.tarball ).toBe(
			`${ registry.url }@wordpress/a/-/a-1.0.0.tgz`
		);
	} );

	it( 'answers 404 for a recorded upstream 404', async () => {
		expect( ( await request( 'GET', '/missing' ) ).status ).toBe( 404 );
	} );

	it( 'rejects writes without the test token', async () => {
		const response = await request(
			'PUT',
			'/@wordpress%2fa',
			publishBody( '@wordpress/a', '1.0.1', 'latest', 'abc' ),
			false
		);
		expect( response.status ).toBe( 401 );
		const whoami = await request( 'GET', '/-/whoami', undefined, false );
		expect( whoami.status ).toBe( 401 );
	} );

	it( 'publishes, serves the tarball and refuses a duplicate', async () => {
		const body = publishBody( '@wordpress/a', '1.0.1', 'latest', 'abc' );
		const created = await request( 'PUT', '/@wordpress%2fa', body );
		expect( created.status ).toBe( 201 );
		const doc = await ( await request( 'GET', '/@wordpress%2fa' ) ).json();
		expect( doc[ 'dist-tags' ].latest ).toBe( '1.0.1' );
		expect( doc.versions[ '1.0.1' ].gitHead ).toBe( 'abc' );
		const response = await fetch( doc.versions[ '1.0.1' ].dist.tarball );
		const archive = Buffer.from( await response.arrayBuffer() );
		expect( summarizePackageTarball( archive ).manifest.version ).toBe(
			'1.0.1'
		);
		const duplicate = await request( 'PUT', '/@wordpress%2fa', body );
		expect( duplicate.status ).toBe( 403 );
	} );

	it( 'applies upload faults in order', async () => {
		registry.setFaults( [
			{ action: 'drop', after: 1, times: 1 },
			{ action: 'fail', after: 2 },
		] );
		const put = ( version ) =>
			request(
				'PUT',
				'/@wordpress%2fa',
				publishBody( '@wordpress/a', version, 'next', 'def' )
			);
		expect( ( await put( '2.0.0-next.1' ) ).status ).toBe( 201 );
		await expect( put( '2.0.0-next.2' ) ).rejects.toThrow();
		expect( ( await put( '2.0.0-next.3' ) ).status ).toBe( 500 );
		registry.setFaults( [] );
		const doc = await ( await request( 'GET', '/@wordpress%2fa' ) ).json();
		// The dropped upload is stored; the failed one is not.
		expect( doc.versions[ '2.0.0-next.2' ] ).toBeDefined();
		expect( doc.versions[ '2.0.0-next.3' ] ).toBeUndefined();
		const dropped = registry.uploads.find(
			( upload ) => upload.version === '2.0.0-next.2'
		);
		expect( dropped.responseDropped ).toBe( true );
	} );

	it( 'seeds a version from another commit', async () => {
		await registry.seedVersion( '@wordpress/b', '3.0.0', {
			gitHead: '0'.repeat( 40 ),
			distTags: { latest: '3.0.0' },
		} );
		const doc = await ( await request( 'GET', '/@wordpress%2fb' ) ).json();
		expect( doc.versions[ '3.0.0' ].gitHead ).toBe( '0'.repeat( 40 ) );
	} );

	it( 'manages dist-tags', async () => {
		const set = await request(
			'PUT',
			'/-/package/@wordpress%2fa/dist-tags/wp-7.2',
			'1.0.1'
		);
		expect( set.status ).toBe( 201 );
		const tags = await (
			await request( 'GET', '/-/package/@wordpress%2fa/dist-tags' )
		).json();
		expect( tags[ 'wp-7.2' ] ).toBe( '1.0.1' );
	} );
} );

describe( 'tarball summary', () => {
	it( 'strips the package directory and reports modes', () => {
		const summary = summarizePackageTarball(
			tarball( 'package/bin/cli.js', '#!/usr/bin/env node\n', 0o755 )
		);
		expect(
			summary.files.map( ( { path: file, mode } ) => [ file, mode ] )
		).toEqual( [ [ 'bin/cli.js', '0755' ] ] );
	} );
} );
