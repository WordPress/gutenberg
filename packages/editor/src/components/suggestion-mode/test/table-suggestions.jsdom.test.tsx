/**
 * Suggestions in a table, through the code that finds, decorates, guards,
 * summarizes and decides them: each tracked change is its own suggestion, in
 * a cell or on a whole row.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import {
	RegistryProvider,
	createReduxStore,
	createRegistry,
} from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as noticesStore } from '@wordpress/notices';
import {
	createBlock,
	getBlockTypes,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import { RichTextData } from '@wordpress/rich-text';
import {
	registerSuggestionFormat,
	unregisterSuggestionFormats,
} from '../../inline-suggestions';
import { buildAnchorIndex, findInlineMarker } from '../anchor-index';
import { suggestionAnnotations } from '../annotate-suggestions';
import { useSuggestionsProvider } from '../provider';
import SuggestionMarkerGuard from '../suggestion-marker-guard';
import { SuggestionSessionProvider } from '../suggestion-session';
import { summarizeOperations } from '../suggestion-summary';

vi.hoisted( () => {
	globalThis.wpVitest.mockMatchMedia();
} );

vi.mock( import( '@wordpress/a11y' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	speak: vi.fn(),
} ) );

const TABLE = 'core/test-table';

type Kind = 'add' | 'del';
const mark = ( kind: Kind, id: number, inner: string, scope?: string ) =>
	`<mark data-suggestion-id="${ id }" data-suggestion-type="${ kind }" data-author="${ id }"${
		scope ? ` data-suggestion-scope="${ scope }"` : ''
	} class="wp-suggestion-${ kind }">${ inner }</mark>`;

const rows = ( lines: string[][] ) =>
	lines.map( ( cells ) => ( {
		cells: cells.map( ( html ) => ( {
			tag: 'td',
			content: RichTextData.fromHTMLString( html ),
		} ) ),
	} ) );
const read = ( attributes: any ) =>
	attributes.body.map( ( { cells }: any ) =>
		cells.map( ( { content }: any ) => content.toHTMLString() )
	);

const op = ( suggestionType: Kind, attribute: string, scope?: string ) => ( {
	type: 'inline-suggestion',
	attribute,
	suggestionType,
	...( scope && { scope } ),
} );
const payload = ( ...args: Parameters< typeof op > ) => ( {
	schemaVersion: 2,
	blockName: TABLE,
	baseRevision: null,
	operations: [ op( ...args ) ],
} );

// 1 adds text, 2 deletes text in another cell of the same row, 3 adds a row,
// 4 deletes one.
const BODY = [
	[ `10${ mark( 'add', 1, '%' ) }`, mark( 'del', 2, 'old' ) ],
	[ mark( 'add', 3, 'c', 'row' ), mark( 'add', 3, 'd', 'row' ) ],
	[ mark( 'del', 4, 'e', 'row' ), mark( 'del', 4, 'f', 'row' ) ],
];
const PAYLOADS: Record< number, ReturnType< typeof payload > > = {
	1: payload( 'add', 'body.0.cells.0.content' ),
	2: payload( 'del', 'body.0.cells.1.content' ),
	3: payload( 'add', 'body.1.cells.0.content', 'row' ),
	4: payload( 'del', 'body.2.cells.0.content', 'row' ),
};

function setup( body: string[][] ) {
	const registry = createRegistry();
	registry.register( noticesStore );
	registry.register( blockEditorStore );
	registry.register(
		createReduxStore( 'core', {
			reducer: ( state = {} ) => state,
			actions: {
				saveEntityRecord:
					( kind: string, name: string, record: any ) =>
					async () => ( { id: record.id } ),
			},
			selectors: {
				getEditedEntityRecord: () => null,
				getEntityRecord: () => null,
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
	const block = createBlock( TABLE, {
		body: rows( body ),
		metadata: { noteId: [ 1, 2, 3, 4 ] },
	} );
	registry.dispatch( blockEditorStore ).resetBlocks( [ block ] );
	let provider: ReturnType< typeof useSuggestionsProvider >;
	function Capture() {
		provider = useSuggestionsProvider();
		return null;
	}
	render(
		<RegistryProvider value={ registry }>
			<SuggestionSessionProvider>
				<Capture />
				<SuggestionMarkerGuard />
			</SuggestionSessionProvider>
		</RegistryProvider>
	);
	const attributes = (): any =>
		registry
			.select( blockEditorStore )
			.getBlockAttributes( block.clientId );
	const decide = ( id: number, decision: 'accept' | 'reject' ) =>
		act( async () => {
			const args = {
				commentId: id,
				clientId: block.clientId,
				payload: PAYLOADS[ id ],
			};
			await ( decision === 'accept'
				? provider.applySuggestion( args )
				: provider.rejectSuggestion( args ) );
		} );
	return { registry, block, attributes, decide };
}

describe( 'suggestions in a table', () => {
	beforeAll( () => {
		registerSuggestionFormat();
		registerBlockType( TABLE, {
			apiVersion: 3,
			attributes: {
				body: { type: 'array', default: [] },
				metadata: { type: 'object' },
			},
			save: () => null,
			category: 'text',
			title: 'Test Table',
		} as any );
	} );

	afterAll( () => {
		unregisterSuggestionFormats();
		getBlockTypes().forEach( ( type ) => unregisterBlockType( type.name ) );
	} );

	it( 'finds each marker in its cell', () => {
		const { registry, block } = setup( BODY );
		const blockEditor = registry.select( blockEditorStore );
		expect( findInlineMarker( blockEditor, 2 ) ).toEqual( {
			clientId: block.clientId,
			attribute: 'body.0.cells.1.content',
		} );
		expect( [ ...buildAnchorIndex( blockEditor, true ).inline ] ).toEqual( [
			'1',
			'2',
			'3',
			'4',
		] );
	} );

	it( 'decorates every cell of a row, wherever the payload says it is', () => {
		const { attributes } = setup( BODY );
		const thread = {
			id: 3,
			status: 'hold',
			blockClientId: 'abc',
			meta: {
				_wp_suggestion: JSON.stringify(
					payload( 'add', 'body.7.cells.0.content', 'row' )
				),
			},
		};
		expect( suggestionAnnotations( [ thread ], attributes ) ).toEqual( [
			{
				id: '3',
				clientId: 'abc',
				attributeKey: 'body.1.cells.0.content',
				start: 0,
				end: 1,
			},
			{
				id: '3:1',
				clientId: 'abc',
				attributeKey: 'body.1.cells.1.content',
				start: 0,
				end: 1,
			},
		] );
	} );

	it( 'accepts and rejects each on its own', async () => {
		const { attributes, decide } = setup( BODY );
		await decide( 3, 'reject' );
		expect( read( attributes() ) ).toEqual( [ BODY[ 0 ], BODY[ 2 ] ] );
		await decide( 1, 'accept' );
		await decide( 2, 'reject' );
		expect( read( attributes() ) ).toEqual( [
			[ '10%', 'old' ],
			BODY[ 2 ],
		] );
		await decide( 4, 'accept' );
		expect( read( attributes() ) ).toEqual( [ [ '10%', 'old' ] ] );
	} );

	it( 'removes a table whose only row goes', async () => {
		const { registry, decide } = setup( [ BODY[ 2 ] ] );
		await decide( 4, 'accept' );
		expect( registry.select( blockEditorStore ).getBlocks() ).toEqual( [] );
	} );

	it( 'puts merged markers of a cell in order, keeping their scope', () => {
		const { attributes } = setup( [
			[ 'a', mark( 'del', 4, mark( 'add', 3, 'c', 'row' ), 'row' ) ],
		] );
		expect( read( attributes() )[ 0 ] ).toEqual( [
			'a',
			mark( 'add', 3, mark( 'del', 4, 'c', 'row' ), 'row' ),
		] );
	} );

	it( 'says what is proposed', () => {
		const label = ( kind: Kind, scope: string | undefined, text: string ) =>
			summarizeOperations( [
				{ ...op( kind, 'body.0.cells.0.content', scope ), text },
			] );
		expect( label( 'add', 'row', 'c | d' ) ).toEqual( [
			{ label: 'Insert row:', value: '“c | d”' },
		] );
		expect( label( 'del', 'row', '' ) ).toEqual( [
			{ label: 'Delete row:', value: '(empty)' },
		] );
		expect( label( 'del', 'cell', 'x' )[ 0 ].label ).toBe( 'Delete cell:' );
		expect( label( 'add', undefined, 'x' )[ 0 ].label ).toBe( 'Add:' );
	} );
} );
