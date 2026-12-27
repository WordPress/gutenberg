import { beforeEach, describe, expect, it, vi } from 'vitest';
import apiFetch from '@wordpress/api-fetch';
import { convertSyncedPatternToStatic, importPatternFiles } from '../actions';
import { PATTERN_OVERRIDES_BINDING_SOURCE } from '../../constants';
import { createZip } from '../../utils/test/fixtures/create-zip';

vi.mock( '@wordpress/api-fetch', () => ( { default: vi.fn() } ) );

/**
 * Runs the action against a fake block editor registry and returns the blocks
 * that replace the pattern block.
 *
 * @param innerBlocks The inner blocks of the pattern block.
 */
function detach( innerBlocks: Array< Record< string, unknown > > ) {
	const patternBlock = {
		clientId: 'pattern',
		name: 'core/block',
		attributes: {},
		innerBlocks,
	};
	const replaceBlocks = vi.fn();
	const registry = {
		select: () => ( {
			getBlock: () => patternBlock,
			getBlocks: () => innerBlocks,
		} ),
		dispatch: () => ( { replaceBlocks } ),
	};

	// The action only uses the registry.
	convertSyncedPatternToStatic( 'pattern' )( { registry } as never );

	return replaceBlocks.mock.calls[ 0 ][ 1 ] as Array< Record< string, any > >;
}

const paragraph = (
	clientId: string,
	bindings: Record< string, unknown >
) => ( {
	clientId,
	name: 'core/paragraph',
	attributes: { content: 'Text', metadata: { name: clientId, bindings } },
	innerBlocks: [],
} );

describe( 'convertSyncedPatternToStatic', () => {
	it( 'removes the pattern overrides bindings', () => {
		const [ block ] = detach( [
			paragraph( 'overridable', {
				__default: { source: PATTERN_OVERRIDES_BINDING_SOURCE },
			} ),
		] );

		expect( block.attributes.metadata?.bindings ).toBeUndefined();
	} );

	it( 'keeps the bindings that use other sources', () => {
		const metaBinding = {
			source: 'core/post-meta',
			args: { key: 'subtitle' },
		};
		const [ block ] = detach( [
			paragraph( 'bound', { content: metaBinding } ),
		] );

		expect( block.attributes.metadata?.bindings ).toEqual( {
			content: metaBinding,
		} );
	} );

	it( 'drops only the overrides when a block has both', () => {
		const metaBinding = {
			source: 'core/post-meta',
			args: { key: 'subtitle' },
		};
		const [ block ] = detach( [
			paragraph( 'both', {
				content: { source: PATTERN_OVERRIDES_BINDING_SOURCE },
				anchor: metaBinding,
			} ),
		] );

		expect( block.attributes.metadata?.bindings ).toEqual( {
			anchor: metaBinding,
		} );
	} );
} );

describe( 'importPatternFiles', () => {
	const patternJSON = ( title: string ) =>
		JSON.stringify( { __file: 'wp_block', title, content: '<p>Text</p>' } );
	const jsonFile = ( name: string, content = patternJSON( name ) ) =>
		new File( [ content ], name );

	beforeEach( () => {
		vi.mocked( apiFetch )
			.mockReset()
			.mockImplementation( async ( { data } ) => ( {
				title: { raw: data.title },
			} ) );
	} );

	async function importFiles(
		files: Array< File >,
		categories?: Array< number >
	) {
		const actions = {
			createSuccessNotice: vi.fn(),
			createErrorNotice: vi.fn(),
			removeNotice: vi.fn(),
			receiveEntityRecords: vi.fn(),
		};
		const patterns = await importPatternFiles(
			files,
			categories
		)( { registry: { dispatch: () => actions } } as never );

		return {
			patterns,
			titles: patterns.map( ( pattern ) => pattern.title.raw ),
			received: actions.receiveEntityRecords.mock.calls,
			success: actions.createSuccessNotice.mock.calls,
			errors: actions.createErrorNotice.mock.calls,
		};
	}

	it( 'names the pattern when importing one file', async () => {
		const { titles, success, errors } = await importFiles(
			[ jsonFile( 'one.json' ) ],
			[ 7 ]
		);

		expect( titles ).toEqual( [ 'one.json' ] );
		expect( apiFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/blocks',
			method: 'POST',
			data: {
				title: 'one.json',
				content: '<p>Text</p>',
				status: 'publish',
				meta: undefined,
				wp_pattern_category: [ 7 ],
			},
		} );
		expect( success ).toHaveLength( 1 );
		expect( success[ 0 ][ 0 ] ).toBe( 'Imported "one.json" from JSON.' );
		expect( errors ).toHaveLength( 0 );
	} );

	it( 'imports JSON files and zip archives together', async () => {
		const zip = new File(
			[
				await createZip( [
					{ path: 'b.json', content: patternJSON( 'b' ) },
					{
						path: 'folder/c.JSON',
						content: patternJSON( 'c' ),
						deflate: true,
					},
					{ path: 'readme.txt', content: 'Skipped' },
					{ path: '__MACOSX/._b.json', content: 'Skipped' },
					{ path: 'folder/._c.json', content: 'Skipped' },
				] ),
			],
			'patterns-export.zip'
		);
		const { titles, success, errors } = await importFiles( [
			jsonFile( 'a' ),
			zip,
		] );

		expect( titles ).toEqual( [ 'a', 'b', 'c' ] );
		expect( success[ 0 ][ 0 ] ).toBe( '3 patterns imported.' );
		expect( errors ).toHaveLength( 0 );
	} );

	it( 'imports the valid files when others fail, in a single notice', async () => {
		const { titles, success, errors } = await importFiles( [
			jsonFile( 'a.json' ),
			jsonFile( 'broken.json', '{' ),
			jsonFile( 'null.json', 'null' ),
			jsonFile( 'broken.zip', 'Not a zip' ),
			new File(
				[ await createZip( [ { path: 'readme.txt' } ] ) ],
				'empty.zip'
			),
			jsonFile( 'b.json' ),
		] );

		expect( titles ).toEqual( [ 'a.json', 'b.json' ] );
		expect( success ).toHaveLength( 0 );
		expect( errors ).toHaveLength( 1 );
		expect( errors[ 0 ][ 0 ] ).toBe(
			"2 patterns imported. Couldn't import broken.json (Invalid JSON file), null.json (Invalid pattern JSON file), broken.zip (Invalid zip file), empty.zip (No pattern JSON files found)."
		);
	} );

	it( 'shows the message of a failed request', async () => {
		// REST errors are plain objects.
		vi.mocked( apiFetch ).mockRejectedValue( {
			code: 'rest_cannot_create',
			message: 'Sorry, you are not allowed to do that.',
		} );
		const { errors, received } = await importFiles( [
			jsonFile( 'a.json' ),
		] );

		expect( received ).toHaveLength( 0 );
		expect( errors[ 0 ][ 0 ] ).toBe(
			"Couldn't import a.json (Sorry, you are not allowed to do that.)."
		);
	} );

	it( 'refreshes the list of patterns once', async () => {
		const { patterns, received } = await importFiles( [
			jsonFile( 'a' ),
			jsonFile( 'broken', '{' ),
			jsonFile( 'b' ),
		] );

		expect( patterns ).toHaveLength( 2 );
		expect( received ).toEqual( [
			[ 'postType', 'wp_block', patterns, undefined, true ],
		] );
	} );

	it( 'limits how many failures it names', async () => {
		const { errors } = await importFiles(
			Array.from( { length: 7 }, ( _, i ) =>
				jsonFile( `${ i }.json`, '{' )
			)
		);

		expect( errors[ 0 ][ 0 ] ).toMatch(
			/4\.json \(Invalid JSON file\), and 2 more files\.$/
		);
	} );
} );
