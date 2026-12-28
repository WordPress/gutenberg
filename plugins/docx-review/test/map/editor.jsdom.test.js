/* eslint-disable import/no-unresolved -- vitest.config.mjs finds the editor's packages. */
/**
 * The mapper against the editor itself: every imported block is one the
 * block library accepts, and accepting or rejecting everything there gives
 * what `resolve()` predicts.
 *
 * Reads `trial/sample.docx`, and with `DOCX_CORPUS=<folder>` every file in it.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
// eslint-disable-next-line testing-library/no-manual-cleanup -- The components are rendered in every test.
import { act, cleanup, render } from '@testing-library/react';
import {
	createReduxStore,
	createRegistry,
	RegistryProvider,
} from '@wordpress/data';
import { parse, serialize } from '@wordpress/blocks';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { registerCoreBlocks } from '@wordpress/block-library';
import { createElement } from '@wordpress/element';
import { store as noticesStore } from '@wordpress/notices';
import { create, toHTMLString } from '@wordpress/rich-text';
import '@wordpress/format-library';
import '../../../../packages/editor/src/hooks';
import { updateFootnotesFromMeta } from '../../../../packages/core-data/src/footnotes';
import { registerSuggestionFormat } from '../../../../packages/editor/src/components/inline-suggestions';
import { useSuggestionsProvider } from '../../../../packages/editor/src/components/suggestion-mode/provider';
import { readDocx } from '../../src/core/read.ts';
import {
	change as wordChange,
	doc,
	item,
	nestedChanges,
	paragraph,
	text,
} from './fixtures.ts';
import { resolve } from '../../src/core/resolve.ts';
import { toWordPress } from '../../src/core/to-wordpress.ts';
import { cellOf, chainOf, numberedChainOf } from './chains.ts';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );
// Notes are saved in batches; the server takes them all.
vi.mock( import( '@wordpress/api-fetch' ), () => ( {
	default: async ( { data } ) => ( {
		responses: data.requests.map( ( { path } ) => ( {
			status: 200,
			body: { id: Number( path.split( '/' ).at( -1 ) ) },
		} ) ),
	} ),
} ) );

const ROOT = join( process.cwd(), 'plugins/docx-review' );
const corpus = process.env.DOCX_CORPUS;
const only = process.env.DOCX_ONLY ?? '';
const files = [
	join( ROOT, 'trial/sample.docx' ),
	...( corpus && existsSync( corpus )
		? readdirSync( corpus )
				.filter( ( name ) => name.endsWith( '.docx' ) )
				.map( ( name ) => join( corpus, name ) )
		: [] ),
].filter( ( file ) => file.includes( only ) );

const load = ( file ) =>
	toWordPress( readDocx( new Uint8Array( readFileSync( file ) ) ) );

const flatten = ( blocks ) =>
	blocks.flatMap( ( block ) => [ block, ...flatten( block.innerBlocks ) ] );

// Decides everything with the editor's own code.
async function decideInEditor(
	{ content, notes, footnotes },
	decision,
	isWanted = () => true,
	pressed = null
) {
	const records = notes
		.filter( ( { kind } ) => kind === 'suggestion' )
		.map( ( { id, author, payload } ) => ( {
			id,
			author: 0,
			author_name: author,
			parent: 0,
			post: 1,
			type: 'note',
			status: 'hold',
			meta: { _wp_suggestion: JSON.stringify( payload ) },
		} ) );
	const registry = createRegistry();
	registry.register( noticesStore );
	registry.register( blockEditorStore );
	registry.register(
		createReduxStore( 'core', {
			reducer: ( state = {} ) => state,
			actions: {
				saveEntityRecord:
					( kind, name, { id } ) =>
					async () => ( { id } ),
				receiveEntityRecords: () => ( { type: 'NOOP' } ),
			},
			selectors: {
				getEditedEntityRecord: () => null,
				getEntityRecords: () => records,
				getEntityRecord: ( state, kind, name, id ) =>
					records.find( ( record ) => record.id === Number( id ) ),
				getCurrentUser: () => null,
			},
		} )
	);
	registry.register(
		createReduxStore( 'core/interface', {
			reducer: ( state = {} ) => state,
			actions: { enableComplementaryArea: () => ( { type: 'NOOP' } ) },
			selectors: { getActiveComplementaryArea: () => null },
		} )
	);
	const blocks = parse( content );
	registry.dispatch( blockEditorStore ).resetBlocks( blocks );
	const threads = records.map( ( record ) => ( {
		...record,
		blockClientId:
			flatten( blocks ).find( ( { attributes } ) =>
				attributes.metadata?.noteId?.includes( record.id )
			)?.clientId ?? null,
	} ) );
	let provider;
	function Capture() {
		provider = useSuggestionsProvider();
		return null;
	}
	render(
		createElement(
			RegistryProvider,
			{ value: registry },
			createElement( Capture )
		)
	);
	let result;
	await act( async () => {
		if ( pressed ) {
			// The button on one card.
			const { id, blockClientId } = threads.find(
				( thread ) => thread.id === pressed
			);
			const decide =
				decision === 'applied'
					? provider.applySuggestion
					: provider.rejectSuggestion;
			await decide( {
				commentId: id,
				clientId: blockClientId,
				payload: notes.find( ( note ) => note.id === id ).payload,
			} );
			result = { skipped: [] };
			return;
		}
		result = await provider.decideAll(
			decision,
			threads.filter( isWanted )
		);
	} );
	// What an edit in the editor does with the footnotes.
	const decided = updateFootnotesFromMeta(
		registry.select( blockEditorStore ).getBlocks(),
		{ footnotes: JSON.stringify( footnotes ) }
	);
	return {
		footnotes: decided.meta
			? JSON.parse( decided.meta.footnotes )
			: footnotes,
		skipped: result.skipped.map( ( { thread, reason } ) => [
			thread.id,
			reason,
		] ),
		content: serialize( decided.blocks ),
	};
}

// Content as saved, without the footnotes block, which may stay empty.
const register = () => {
	if ( ! globalThis.docxBlocksRegistered ) {
		globalThis.docxBlocksRegistered = true;
		registerCoreBlocks();
		registerSuggestionFormat();
	}
};

const saved = ( content ) =>
	serialize( parse( content ) )
		.replace( '\n\n<!-- wp:footnotes /-->', '' )
		.replace( '<!-- wp:footnotes /-->', '' );

describe( 'a split or merge decided on its own', () => {
	beforeAll( register );
	afterEach( cleanup );

	it.each( [
		[ 'r3', 'applied', 'accept' ],
		[ 'r3', 'rejected', 'reject' ],
		[ 'r6', 'applied', 'accept' ],
		[ 'r6', 'rejected', 'reject' ],
	] )(
		'leaves the changes in its text to decide: %s %s',
		async ( change, ours, own ) => {
			const imported = toWordPress( nestedChanges() );
			const ids = imported.notes
				.filter( ( { word } ) => word.changeIds.includes( change ) )
				.map( ( { id } ) => id );
			const { content, skipped } = await decideInEditor(
				imported,
				ours,
				( { id } ) => ids.includes( id )
			);
			const expected = resolve( imported, { [ ids[ 0 ] ]: own } );
			expect( skipped ).toEqual( [] );
			expect( saved( content ) ).toBe( saved( expected.content ) );
			// And then the rest, from the saved post.
			const rest = await decideInEditor(
				{ ...expected, content: saved( content ) },
				'applied'
			);
			expect( rest.skipped ).toEqual( [] );
			expect( rest.content ).not.toMatch(
				/wp-suggestion-|"suggestion":/
			);
		}
	);
} );

describe( 'a change shown in several versions of a paragraph', () => {
	beforeAll( register );
	afterEach( cleanup );

	const imported = toWordPress( nestedChanges() );
	const copies = imported.notes.filter( ( { payload } ) => payload.copyOf );

	it.each(
		copies.flatMap( ( { id, word } ) => [
			[ word.changeIds[ 0 ], id, 'applied', 'accept' ],
			[ word.changeIds[ 0 ], id, 'rejected', 'reject' ],
		] )
	)( 'is decided in all of them: %s, note %i %s', async ( ...args ) => {
		const [ , id, ours, own ] = args;
		const { content } = await decideInEditor(
			imported,
			ours,
			undefined,
			id
		);
		expect( saved( content ) ).toBe(
			saved( resolve( imported, { [ id ]: own } ).content )
		);
	} );

	it.each( [
		[ 'applied', 'accept' ],
		[ 'rejected', 'reject' ],
	] )( 'is decided when one version is gone: %s', async ( ours, own ) => {
		const [ first, second ] = copies.filter(
			( { word } ) => word.changeIds[ 0 ] === 'r1'
		);
		const left = {
			...imported,
			content: serialize(
				parse( imported.content ).filter(
					( { attributes } ) =>
						! attributes.metadata?.noteId?.includes( first.id )
				)
			),
		};
		const expected = saved(
			resolve( left, { [ second.id ]: own } ).content
		);
		const one = await decideInEditor( left, ours, undefined, second.id );
		expect( saved( one.content ) ).toBe( expected );
		const all = await decideInEditor( left, ours );
		expect( all.content ).not.toContain(
			`data-suggestion-id="${ second.id }"`
		);
	} );
} );

describe( 'a format change of another date', () => {
	beforeAll( register );
	afterEach( cleanup );

	// The order of the keys in `metadata` has no meaning.
	const sorted = ( content ) =>
		saved( content ).replace(
			/^<!-- wp:\S+ (\{.*\}) -->$/gm,
			( all, json ) => {
				const { metadata, ...attributes } = JSON.parse( json );
				return all.replace(
					json,
					JSON.stringify( {
						...attributes,
						metadata: Object.fromEntries(
							Object.entries( metadata ?? {} ).sort(
								( [ a ], [ b ] ) => ( a < b ? -1 : 1 )
							)
						),
					} )
				);
			}
		);
	const format = {
		format: { heading: 3 },
		formatChange: { change: 'r2', before: { heading: 2 } },
	};
	const whole = [
		paragraph( [ 'a' ] ),
		paragraph( [ text( 'b', [ 'r1' ] ) ], { mark: [ 'r1' ], ...format } ),
		paragraph( [ 'c' ] ),
	];
	const split = [
		paragraph( [ 'one ' ], { mark: [ 'r1' ], format: { heading: 2 } } ),
		paragraph( [ 'two' ], format ),
	];
	const cases = Object.entries( {
		'an added paragraph': [ whole, 'insert' ],
		'a removed paragraph': [ whole, 'delete' ],
		'a split paragraph': [ split, 'insert' ],
	} ).flatMap( ( [ name, [ blocks, kind ] ] ) => {
		const imported = toWordPress(
			doc( blocks, [
				wordChange( 'r1', kind ),
				{
					...wordChange( 'r2', 'paragraph-format' ),
					date: '2021-01-01T00:00:00Z',
				},
			] )
		);
		return imported.notes.flatMap( ( { id, word } ) =>
			[
				[ 'applied', 'accept' ],
				[ 'rejected', 'reject' ],
			].map( ( [ ours, own ] ) => [
				name,
				word.changeIds[ 0 ],
				id,
				ours,
				own,
				imported,
			] )
		);
	} );

	it.each( cases )(
		'is decided apart from %s: %s, note %i %s',
		async ( ...args ) => {
			const [ , , id, ours, own, imported ] = args;
			const { content } = await decideInEditor(
				imported,
				ours,
				undefined,
				id
			);
			expect( sorted( content ) ).toBe(
				sorted( resolve( imported, { [ id ]: own } ).content )
			);
			const all = await decideInEditor( imported, ours );
			expect( all.skipped ).toEqual( [] );
			expect( sorted( all.content ) ).toBe(
				sorted(
					resolve(
						imported,
						Object.fromEntries(
							imported.notes.map( ( note ) => [ note.id, own ] )
						)
					).content
				)
			);
		}
	);
} );

describe( 'chains of split and merged paragraphs', () => {
	beforeAll( register );
	afterEach( cleanup );

	// Whatever the order of the keys of an attribute.
	const plain = ( value ) =>
		JSON.parse( JSON.stringify( value ), ( key, entry ) =>
			entry && typeof entry === 'object' && ! Array.isArray( entry )
				? Object.fromEntries(
						Object.entries( entry ).sort( ( [ a ], [ b ] ) =>
							a < b ? -1 : 1
						)
					)
				: entry
		);
	const tree = ( blocks ) =>
		blocks.map( ( { name, attributes, innerBlocks } ) => {
			const { metadata, ...others } = plain( attributes );
			return [
				name,
				others,
				metadata && Object.keys( metadata ).length ? metadata : null,
				tree( innerBlocks ),
			];
		} );
	const shape = ( content ) => tree( parse( saved( content ) ) );
	const seeds = Array.from(
		{ length: Number( process.env.DOCX_CHAINS ?? 40 ) },
		( _, at ) => [ [ 'plain', 'numbered', 'cell' ][ at % 3 ], at ]
	);

	it.each( seeds )(
		'are valid and decided as resolved: %s %i',
		async ( kind, seed ) => {
			const imported = toWordPress(
				{
					plain: chainOf,
					numbered: numberedChainOf,
					cell: cellOf,
				}[ kind ]( seed )
			);
			const blocks = parse( imported.content );
			expect(
				flatten( blocks ).every( ( { isValid } ) => isValid )
			).toBe( true );
			expect( serialize( blocks ) ).toBe( imported.content );
			for ( const { id } of imported.notes ) {
				for ( const [ ours, own ] of [
					[ 'applied', 'accept' ],
					[ 'rejected', 'reject' ],
				] ) {
					const { content } = await decideInEditor(
						imported,
						ours,
						undefined,
						id
					);
					expect(
						shape( content ),
						`note ${ id } ${ ours }`
					).toEqual(
						shape( resolve( imported, { [ id ]: own } ).content )
					);
					cleanup();
				}
			}
		}
	);
} );

describe( 'text WordPress would act on', () => {
	beforeAll( register );

	it( 'keeps what stops that when the editor saves it', () => {
		const { content } = toWordPress(
			doc( [
				paragraph( [ 'https://video.example/watch?v=1' ] ),
				paragraph( [ '[embed]https://video.example/1[/embed]' ] ),
				item( 0, [ '[video src="https://video.example/1.mp4"]' ] ),
			] )
		);
		expect( content.match( /docx-literal/g ) ).toHaveLength( 5 );
		const blocks = parse( content );
		expect( flatten( blocks ).every( ( { isValid } ) => isValid ) ).toBe(
			true
		);
		expect( serialize( blocks ) ).toBe( content );
		// Also when the text is read and written as rich text.
		const [ { attributes } ] = blocks;
		expect(
			toHTMLString( {
				value: create( { html: String( attributes.content ) } ),
			} )
		).toBe( String( attributes.content ) );
	} );
} );

describe( 'a list in parts, around skipped levels', () => {
	beforeAll( register );

	it( 'is valid and is saved unchanged', () => {
		const numbered = ( level, name, start ) =>
			item( level, [ name ], {
				format: { list: { ordered: true, level, numId: '1', start } },
			} );
		const { content } = toWordPress(
			doc( [
				numbered( 0, 'a', 1 ),
				numbered( 2, 'b', 1 ),
				numbered( 1, 'c', 1 ),
				numbered( 0, 'd', 2 ),
			] )
		);
		const blocks = parse( content );
		expect( flatten( blocks ).every( ( { isValid } ) => isValid ) ).toBe(
			true
		);
		expect( serialize( blocks ) ).toBe( content );
	} );
} );

describe.each( files.map( ( file ) => [ file.split( '/' ).at( -1 ), file ] ) )(
	'%s',
	( _name, file ) => {
		beforeAll( register );
		afterEach( cleanup );

		it( 'is valid and is saved unchanged', () => {
			const { content } = load( file );
			const blocks = parse( content );
			expect(
				flatten( blocks )
					.filter( ( { isValid } ) => ! isValid )
					.map( ( { originalContent } ) => originalContent )
			).toEqual( [] );
			expect( serialize( blocks ) ).toBe( content );
			// What saving writes once anything in the text was edited.
			const htmlOf = ( { attributes } ) =>
				attributes.content?.toHTMLString?.();
			for ( const html of flatten( blocks )
				.map( htmlOf )
				.filter( Boolean ) ) {
				const record = create( { html } );
				expect( toHTMLString( { value: record } ) ).toBe(
					// The same characters, written as themselves.
					html
						.replaceAll( '&nbsp;', '\u00A0' )
						.replaceAll( '&gt;', '>' )
				);
			}
		} );

		it.each( [
			[ 'applied', 'accept' ],
			[ 'rejected', 'reject' ],
		] )(
			'decides everything as the editor does: %s',
			async ( ours, own ) => {
				const imported = load( file );
				const { content, footnotes, skipped } = await decideInEditor(
					imported,
					ours
				);
				const decisions = Object.fromEntries(
					imported.notes
						.filter( ( { kind } ) => kind === 'suggestion' )
						.map( ( { id } ) => [ id, own ] )
				);
				expect( skipped ).toEqual( [] );
				const expected = resolve( imported, decisions );
				expect( saved( content ) ).toBe( saved( expected.content ) );
				expect( footnotes ).toEqual( expected.footnotes );
			}
		);
	}
);
/* eslint-enable import/no-unresolved */
