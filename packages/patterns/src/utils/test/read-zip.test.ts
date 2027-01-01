import { describe, expect, it } from 'vitest';
import { readZipEntries } from '../read-zip';
import { createZip } from './fixtures/create-zip';

async function readAll( data: Uint8Array< ArrayBuffer > ) {
	const entries = await readZipEntries( new Blob( [ data ] ) );
	return Promise.all(
		entries.map( async ( { path, getFile } ) => {
			const file = await getFile();
			return [ path, file.name, await file.text() ];
		} )
	);
}

describe( 'readZipEntries', () => {
	it( 'reads stored and deflated files', async () => {
		const long = 'Ünïcode '.repeat( 5000 );
		expect(
			await readAll(
				await createZip( [
					{ path: 'stored.json', content: 'one' },
					{ path: 'folder/' },
					{
						path: 'folder/défläted.json',
						content: long,
						deflate: true,
					},
					{ path: 'empty.json' },
				] )
			)
		).toEqual( [
			[ 'stored.json', 'stored.json', 'one' ],
			[ 'folder/défläted.json', 'défläted.json', long ],
			[ 'empty.json', 'empty.json', '' ],
		] );
	} );

	it( 'reads an archive with a comment', async () => {
		expect(
			await readAll(
				await createZip(
					[ { path: 'a.json', content: 'a' } ],
					'A comment'
				)
			)
		).toEqual( [ [ 'a.json', 'a.json', 'a' ] ] );
	} );

	it( 'returns nothing for an empty archive', async () => {
		expect( await readAll( await createZip( [] ) ) ).toEqual( [] );
	} );

	it.each( [
		[ 'is empty', () => new Uint8Array() ],
		[ 'is another kind of file', () => new Uint8Array( 500 ).fill( 65 ) ],
		[
			'is cut off at the start',
			async () =>
				(
					await createZip( [ { path: 'a.json', content: 'a' } ] )
				).slice( 60 ),
		],
		[
			'is cut off at the end',
			async () =>
				(
					await createZip( [ { path: 'a.json', content: 'a' } ] )
				).slice( 0, -1 ),
		],
	] )( 'rejects when the file %s', async ( _, getData ) => {
		const archive = new Blob( [ await getData() ] );
		await expect( readZipEntries( archive ) ).rejects.toThrow(
			'Invalid zip file'
		);
	} );

	it( 'rejects only the files that cannot be read', async () => {
		const data = await createZip( [
			{ path: 'good.json', content: 'good', deflate: true },
			{ path: 'secret.json', content: 'secret', flags: 1 },
			{ path: 'lzma.json', content: 'lzma', method: 14 },
			{ path: 'corrupt.json', content: 'not deflated', method: 8 },
			{
				path: 'larger.json',
				content: 'a'.repeat( 100_000 ),
				deflate: true,
				size: 10,
			},
			{ path: 'smaller.json', content: 'a', size: 10 },
			{ path: 'huge.json', content: 'a', size: 51 * 1024 * 1024 },
		] );
		const [ good, secret, lzma, corrupt, larger, smaller, huge ] =
			await readZipEntries( new Blob( [ data ] ) );

		expect( await ( await good.getFile() ).text() ).toBe( 'good' );
		await expect( secret.getFile() ).rejects.toThrow(
			'The file is password protected'
		);
		await expect( lzma.getFile() ).rejects.toThrow(
			'Unsupported zip compression'
		);
		for ( const entry of [ corrupt, larger, smaller ] ) {
			await expect( entry.getFile() ).rejects.toThrow(
				'Invalid zip file'
			);
		}
		await expect( huge.getFile() ).rejects.toThrow(
			'The file is too large'
		);
	} );
} );
