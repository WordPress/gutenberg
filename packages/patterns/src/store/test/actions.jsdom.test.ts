import { describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import {
	convertSyncedPatternToStatic,
	createPattern as createPatternAction,
	importPatternFiles,
} from '../actions';
import { PATTERN_OVERRIDES_BINDING_SOURCE } from '../../constants';
import { createZip } from '../../utils/test/fixtures/create-zip';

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

	async function importFiles(
		files: Array< File >,
		{
			categories,
			saveEntityRecord = vi.fn( async ( _kind, _name, record ) => ( {
				title: { raw: record.title },
			} ) ),
		}: {
			categories?: Array< number >;
			saveEntityRecord?: Mock< ( ...args: Array< any > ) => any >;
		} = {}
	) {
		const events: Array< string > = [];
		const actions = {
			createInfoNotice: vi.fn(),
			createSuccessNotice: vi.fn(),
			createErrorNotice: vi.fn(),
			removeNotice: vi.fn(),
			saveEntityRecord: ( ...args: Array< unknown > ) => {
				events.push( 'save' );
				return saveEntityRecord( ...args );
			},
			__unstableAcquireStoreLock: async () => {
				events.push( 'lock' );
			},
			__unstableReleaseStoreLock: () => {
				events.push( 'release' );
			},
		};
		const registry = { dispatch: () => actions };
		const dispatch = {
			createPattern: (
				...args: Parameters< typeof createPatternAction >
			) => createPatternAction( ...args )( { registry } as never ),
		};
		const patterns = await importPatternFiles(
			files,
			categories
		)( { dispatch, registry } as never );

		return {
			events,
			titles: patterns.map( ( pattern ) => pattern.title.raw ),
			saved: saveEntityRecord.mock.calls.map(
				( [ , , record ] ) => record
			),
			progress: actions.createInfoNotice.mock.calls,
			removed: actions.removeNotice.mock.calls.flat(),
			success: actions.createSuccessNotice.mock.calls,
			errors: actions.createErrorNotice.mock.calls,
		};
	}

	it( 'names the pattern when importing one file', async () => {
		const { titles, saved, success, errors } = await importFiles(
			[ jsonFile( 'one.json' ) ],
			{ categories: [ 7 ] }
		);

		expect( titles ).toEqual( [ 'one.json' ] );
		expect( saved ).toEqual( [
			{
				title: 'one.json',
				content: '<p>Text</p>',
				status: 'publish',
				meta: undefined,
				wp_pattern_category: [ 7 ],
			},
		] );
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
		const { errors } = await importFiles( [ jsonFile( 'a.json' ) ], {
			// REST errors are plain objects.
			saveEntityRecord: vi.fn().mockRejectedValue( {
				code: 'rest_cannot_create',
				message: 'Sorry, you are not allowed to do that.',
				data: { status: 403 },
			} ),
		} );

		expect( errors[ 0 ][ 0 ] ).toBe(
			"Couldn't import a.json (Sorry, you are not allowed to do that.)."
		);
	} );

	it( 'keeps the content and sync status, also of a blank pattern', async () => {
		const { saved, errors } = await importFiles( [
			jsonFile(
				'blank.json',
				JSON.stringify( {
					__file: 'wp_block',
					title: 'Blank',
					content: '',
					syncStatus: 'unsynced',
				} )
			),
		] );

		expect( errors ).toHaveLength( 0 );
		expect( saved ).toEqual( [
			expect.objectContaining( {
				title: 'Blank',
				content: '',
				meta: { wp_pattern_sync_status: 'unsynced' },
			} ),
		] );
	} );

	it( 'saves under a single lock, so the list is requested once', async () => {
		const { events } = await importFiles( [
			jsonFile( 'a' ),
			jsonFile( 'broken', '{' ),
			jsonFile( 'b' ),
		] );

		expect( events ).toEqual( [ 'lock', 'save', 'save', 'release' ] );
	} );

	it( 'shows a notice while importing', async () => {
		const { progress, removed } = await importFiles( [ jsonFile( 'a' ) ] );

		expect( progress ).toHaveLength( 1 );
		expect( progress[ 0 ][ 0 ] ).toBe( 'Importing patterns…' );
		expect( removed ).toContain( progress[ 0 ][ 1 ].id );
	} );

	it.each( [
		[ 'offline', { code: 'offline_error' } ],
		[ 'without a response', { code: 'fetch_error' } ],
		[ 'logged out', { code: 'rest_cannot_create', data: { status: 401 } } ],
		[
			'not allowed',
			{ code: 'rest_cannot_create', data: { status: 403 } },
		],
	] )( 'stops when %s', async ( _, error ) => {
		const { titles, saved, errors, events } = await importFiles(
			[ 'a', 'b', 'c', 'd' ].map( ( name ) => jsonFile( name ) ),
			{
				saveEntityRecord: vi
					.fn()
					.mockResolvedValueOnce( { title: { raw: 'a' } } )
					.mockRejectedValue( { ...error, message: 'Reason' } ),
			}
		);

		expect( titles ).toEqual( [ 'a' ] );
		expect( saved ).toHaveLength( 2 );
		expect( events.at( -1 ) ).toBe( 'release' );
		expect( errors[ 0 ][ 0 ] ).toBe(
			'Imported "a" from JSON. Couldn\'t import b (Reason). 2 more files weren\'t tried.'
		);
	} );

	it( 'continues when the server rejects one pattern', async () => {
		const { titles, errors } = await importFiles(
			[ jsonFile( 'a' ), jsonFile( 'b' ) ],
			{
				saveEntityRecord: vi
					.fn()
					.mockRejectedValueOnce( {
						code: 'db_insert_error',
						message: 'Reason',
						data: { status: 500 },
					} )
					.mockResolvedValue( { title: { raw: 'b' } } ),
			}
		);

		expect( titles ).toEqual( [ 'b' ] );
		expect( errors[ 0 ][ 0 ] ).toBe(
			'Imported "b" from JSON. Couldn\'t import a (Reason).'
		);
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
