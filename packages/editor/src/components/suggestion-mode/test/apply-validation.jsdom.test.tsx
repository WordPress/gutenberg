/**
 * Accept checks the attribute values a suggestion proposes before it writes
 * them: the suggester wrote them, and the reviewer's save stores them.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import {
	createRegistry,
	createReduxStore,
	RegistryProvider,
} from '@wordpress/data';
import {
	store as blockEditorStore,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { store as noticesStore } from '@wordpress/notices';
import {
	createBlock,
	registerBlockType,
	unregisterBlockType,
	getBlockTypes,
	serialize,
} from '@wordpress/blocks';
import { useSuggestionsProvider } from '../provider';
import { withProposedAttributes } from '../marker';
import { operationsFromMarker } from '../operations';

vi.hoisted( () => {
	globalThis.wpVitest.mockMatchMedia();
} );

const GROUP = 'core/test-apply-group';
const NOTE = 12;

const payloadOf = ( operations: any[], blockName = GROUP ) => ( {
	schemaVersion: 2,
	blockName,
	baseRevision: null,
	operations,
} );

const set = ( attribute: string, after: unknown, before: unknown = null ) => ( {
	type: 'attribute-set',
	attribute,
	before,
	after,
} );

const proposing = ( after: Record< string, unknown >, extra = {} ) => ( {
	noteId: [ NOTE ],
	suggestion: {
		type: 'pending-attributes',
		authorId: 3,
		commentId: NOTE,
		after,
		...extra,
	},
} );

function setup( attributes: Record< string, any > ) {
	const saves: any[] = [];
	const registry = createRegistry();
	registry.register( noticesStore );
	registry.register( blockEditorStore );
	registry.register(
		createReduxStore( 'core', {
			reducer: ( state = {} ) => state,
			actions: {
				saveEntityRecord:
					( kind: string, name: string, record: any ) => async () => {
						saves.push( record );
						return { id: record.id };
					},
			},
			selectors: {
				getEditedEntityRecord: () => null,
				getEntityRecord: () => ( { id: NOTE, author: 3, meta: {} } ),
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
	const block = createBlock( GROUP, attributes );
	registry.dispatch( blockEditorStore ).resetBlocks( [ block ] );
	let provider: ReturnType< typeof useSuggestionsProvider >;
	function Capture() {
		provider = useSuggestionsProvider();
		return null;
	}
	render(
		<RegistryProvider value={ registry }>
			<Capture />
		</RegistryProvider>
	);
	const accept = ( payload: any ) =>
		act( async () => {
			await provider.applySuggestion( {
				commentId: NOTE,
				clientId: block.clientId,
				payload,
			} );
		} );
	// Two clicks on Accept before the first has settled.
	const acceptTwice = ( payload: any ) =>
		act( async () => {
			const args = {
				commentId: NOTE,
				clientId: block.clientId,
				payload,
			};
			await Promise.all( [
				provider.applySuggestion( args ),
				provider.applySuggestion( args ),
			] );
		} );
	return {
		accept,
		acceptTwice,
		saves,
		attributes: (): any =>
			registry
				.select( blockEditorStore )
				.getBlockAttributes( block.clientId ),
		serialized: () =>
			serialize( registry.select( blockEditorStore ).getBlocks() ),
		errors: () =>
			registry
				.select( noticesStore )
				.getNotices()
				.filter( ( notice: any ) => notice.status === 'error' )
				.map( ( notice: any ) => notice.content ),
		successes: () =>
			registry
				.select( noticesStore )
				.getNotices()
				.filter( ( notice: any ) => notice.status === 'success' ),
	};
}

describe( 'accepting an attribute suggestion', () => {
	beforeAll( () => {
		registerBlockType( GROUP, {
			apiVersion: 3,
			attributes: {
				tagName: { type: 'string', default: 'div' },
				url: { type: 'string' },
				alt: { type: 'string' },
				sizes: { type: 'array' },
				caption: { type: 'string', source: 'html', selector: 'p' },
			},
			supports: { anchor: true, color: { background: true } },
			save: ( { attributes: { tagName: Tag } }: any ) => (
				<Tag { ...useInnerBlocksProps.save( useBlockProps.save() ) } />
			),
			category: 'design',
			title: 'Test Apply Group',
		} as any );
	} );

	afterAll( () => {
		getBlockTypes().forEach( ( block ) =>
			unregisterBlockType( block.name )
		);
	} );

	it( 'applies a value the block type allows', async () => {
		const { accept, attributes, serialized, successes } = setup( {
			metadata: proposing( { tagName: 'section', anchor: 'intro' } ),
		} );
		await accept(
			payloadOf( [
				set( 'tagName', 'section' ),
				set( 'anchor', 'intro' ),
			] )
		);
		expect( attributes().tagName ).toBe( 'section' );
		expect( attributes().anchor ).toBe( 'intro' );
		expect( attributes().metadata.suggestion ).toBeUndefined();
		expect( serialized() ).toContain( '<section id="intro"' );
		expect( successes() ).toHaveLength( 1 );
	} );

	it.each( [
		[ 'a script tag name', { tagName: 'script' } ],
		[ 'an attribute the block does not declare', { notDeclared: 'x' } ],
		[ 'a script URL', { url: 'javascript:alert(1)' } ],
		[ 'a value of the wrong type', { url: [ '/about' ] } ],
	] )( 'refuses %s and decides nothing', async ( _label, after ) => {
		const metadata = proposing( { anchor: 'intro', ...after } );
		const { accept, attributes, serialized, saves, errors, successes } =
			setup( { metadata } );
		await accept(
			payloadOf( [
				set( 'anchor', 'intro' ),
				...Object.entries( after ).map( ( [ key, value ] ) =>
					set( key, value )
				),
			] )
		);
		// Nothing lands, not even the valid part of the suggestion.
		expect( attributes() ).toEqual( { tagName: 'div', metadata } );
		expect( serialized() ).not.toContain( '<script' );
		// The note keeps its status: no decision was written.
		expect( saves ).toEqual( [] );
		expect( errors() ).toHaveLength( 1 );
		expect( errors()[ 0 ] ).toMatch( /Reject it to close the note\.$/ );
		expect( successes() ).toHaveLength( 0 );
	} );

	it( 'decides once when accept is asked for twice', async () => {
		const { acceptTwice, attributes, saves, errors, successes } = setup( {
			metadata: proposing( { tagName: 'main' } ),
		} );
		await acceptTwice( payloadOf( [ set( 'tagName', 'main' ) ] ) );
		expect( attributes().tagName ).toBe( 'main' );
		expect( errors() ).toEqual( [] );
		expect( successes() ).toHaveLength( 1 );
		// One provisional decision, and no reopening of the note.
		expect( saves ).toHaveLength( 1 );
	} );

	it( 'refuses a suggestion made for another block type', async () => {
		const metadata = proposing( { anchor: 'intro' } );
		const { accept, attributes, saves, errors } = setup( { metadata } );
		await accept(
			payloadOf( [ set( 'anchor', 'intro' ) ], 'core/test-apply-other' )
		);
		expect( attributes() ).toEqual( { tagName: 'div', metadata } );
		expect( saves ).toEqual( [] );
		expect( errors() ).toEqual( [
			'This block changed type after the suggestion was made. Reject it to close the note.',
		] );
	} );

	describe( 'a metadata proposal', () => {
		const rename = { metadata: { name: 'Hero', bindings: { a: 1 } } };

		it( 'lands on the block beside the metadata it does not name', async () => {
			const { accept, attributes, errors } = setup( {
				metadata: { ...proposing( rename ), categories: [ 'x' ] },
			} );
			await accept( payloadOf( [ set( 'metadata', rename.metadata ) ] ) );
			expect( errors() ).toEqual( [] );
			expect( attributes().metadata ).toEqual( {
				noteId: [ NOTE ],
				categories: [ 'x' ],
				name: 'Hero',
				bindings: { a: 1 },
			} );
		} );

		it( 'lands when it rides on a suggested insertion', async () => {
			const { accept, attributes, errors } = setup( {
				metadata: {
					noteId: [ NOTE ],
					suggestion: {
						type: 'pending-insert',
						authorId: 3,
						commentId: NOTE,
						after: rename,
					},
				},
			} );
			await accept(
				payloadOf( [
					{ type: 'block-insert-after', blockName: GROUP },
					set( 'metadata', rename.metadata ),
				] )
			);
			expect( errors() ).toEqual( [] );
			expect( attributes().metadata ).toEqual( {
				noteId: [ NOTE ],
				name: 'Hero',
				bindings: { a: 1 },
			} );
		} );

		it( 'lands when nested, leaving the outer suggestion pending', async () => {
			const outer = {
				type: 'pending-attributes',
				authorId: 4,
				commentId: 5,
				after: { anchor: 'top' },
			};
			const { accept, attributes, errors } = setup( {
				metadata: {
					noteId: [ 5, NOTE ],
					suggestion: {
						...outer,
						nested: [
							{
								type: 'pending-attributes',
								authorId: 3,
								commentId: NOTE,
								after: rename,
							},
						],
					},
				},
			} );
			await accept( payloadOf( [ set( 'metadata', rename.metadata ) ] ) );
			expect( errors() ).toEqual( [] );
			expect( attributes().metadata ).toEqual( {
				noteId: [ 5, NOTE ],
				name: 'Hero',
				bindings: { a: 1 },
				suggestion: outer,
			} );
		} );
	} );

	describe( 'when the note and the content disagree', () => {
		const CHANGED =
			'This suggestion no longer matches the post. Reload and try again, or reject it.';
		const GONE =
			'This suggestion is no longer in the post. Reject it to close the note.';

		it( 'refuses a note whose value differs from the proposal shown', async () => {
			const metadata = proposing( { anchor: 'shown' } );
			const { accept, attributes, saves, errors } = setup( { metadata } );
			await accept( payloadOf( [ set( 'anchor', 'stale' ) ] ) );
			expect( attributes() ).toEqual( { tagName: 'div', metadata } );
			expect( saves ).toEqual( [] );
			expect( errors() ).toEqual( [ CHANGED ] );
		} );

		it( 'refuses a note that lacks part of the proposal shown', async () => {
			const metadata = proposing( { anchor: 'intro', tagName: 'main' } );
			const { accept, attributes, saves, errors } = setup( { metadata } );
			await accept( payloadOf( [ set( 'anchor', 'intro' ) ] ) );
			expect( attributes() ).toEqual( { tagName: 'div', metadata } );
			expect( saves ).toEqual( [] );
			expect( errors() ).toEqual( [ CHANGED ] );
		} );

		it( 'refuses a structural note whose proposal was added after it was saved', async () => {
			const metadata = {
				noteId: [ NOTE ],
				suggestion: {
					type: 'pending-insert',
					authorId: 3,
					commentId: NOTE,
					after: { anchor: 'late' },
				},
			};
			const { accept, attributes, saves, errors } = setup( { metadata } );
			await accept(
				payloadOf( [
					{ type: 'block-insert-after', blockName: GROUP },
				] )
			);
			expect( attributes() ).toEqual( { tagName: 'div', metadata } );
			expect( saves ).toEqual( [] );
			expect( errors() ).toEqual( [ CHANGED ] );
		} );

		it( 'refuses a note whose proposal is not on the block', async () => {
			const metadata = { noteId: [ NOTE ] };
			const { accept, attributes, saves, errors } = setup( { metadata } );
			await accept( payloadOf( [ set( 'anchor', 'intro' ) ] ) );
			expect( attributes() ).toEqual( { tagName: 'div', metadata } );
			expect( saves ).toEqual( [] );
			expect( errors() ).toEqual( [ GONE ] );
		} );

		describe.each( [
			[
				'removal',
				'pending-remove',
				{ type: 'block-remove', blockName: GROUP },
			],
			[
				'insertion',
				'pending-insert',
				{ type: 'block-insert-after', blockName: GROUP },
			],
			[
				'move',
				'pending-move',
				{
					type: 'block-move',
					blockName: GROUP,
					fromParentClientId: null,
					fromIndex: 0,
					toParentClientId: null,
				},
			],
		] )( 'a suggested %s', ( _label, markerType, operation ) => {
			const otherAuthors = {
				type: markerType,
				authorId: 4,
				commentId: 5,
			};

			it.each( [
				[ 'was withdrawn', { noteId: [ NOTE ] } ],
				[
					"was withdrawn and another author's is on the block",
					{ noteId: [ 5, NOTE ], suggestion: otherAuthors },
				],
			] )( 'is refused when it %s', async ( _case, metadata ) => {
				const { accept, attributes, saves, errors } = setup( {
					metadata,
				} );
				await accept( payloadOf( [ operation ] ) );
				expect( attributes() ).toEqual( { tagName: 'div', metadata } );
				expect( saves ).toEqual( [] );
				expect( errors() ).toEqual( [ GONE ] );
			} );

			it( 'is refused when the block now shows another kind of suggestion', async () => {
				const metadata = proposing( { anchor: 'intro' } );
				const { accept, attributes, saves, errors } = setup( {
					metadata,
				} );
				await accept( payloadOf( [ operation ] ) );
				expect( attributes() ).toEqual( { tagName: 'div', metadata } );
				expect( saves ).toEqual( [] );
				expect( errors() ).toEqual( [ CHANGED ] );
			} );

			it( 'is accepted while the block still shows it', async () => {
				const { accept, attributes, errors, successes } = setup( {
					metadata: {
						noteId: [ NOTE ],
						suggestion: {
							type: markerType,
							authorId: 3,
							commentId: NOTE,
						},
					},
				} );
				await accept( payloadOf( [ operation ] ) );
				expect( errors() ).toEqual( [] );
				expect( successes() ).toHaveLength( 1 );
				expect( attributes()?.metadata?.suggestion ).toBeUndefined();
			} );
		} );

		it( 'accepts when the only difference is a value the block already has', async () => {
			const { accept, attributes, errors } = setup( {
				anchor: 'intro',
				metadata: proposing( { tagName: 'main' } ),
			} );
			await accept(
				payloadOf( [
					set( 'tagName', 'main' ),
					set( 'anchor', 'intro', 'old' ),
				] )
			);
			expect( errors() ).toEqual( [] );
			expect( attributes().tagName ).toBe( 'main' );
			expect( attributes().metadata.suggestion ).toBeUndefined();
		} );

		it( 'accepts a proposal that holds a key the note left out as undefined', async () => {
			// A style panel clears a setting by writing undefined, which
			// the marker keeps until a reload and JSON never stores.
			const { accept, attributes, errors } = setup( {
				metadata: proposing( {
					style: { color: { text: undefined, background: 'blue' } },
				} ),
			} );
			await accept(
				payloadOf( [
					set( 'style', { color: { background: 'blue' } } ),
				] )
			);
			expect( errors() ).toEqual( [] );
			expect( attributes().style ).toEqual( {
				color: { background: 'blue' },
			} );
		} );

		it( 'matches a proposal not yet linked to its note through the block', async () => {
			const { accept, attributes, errors } = setup( {
				metadata: {
					noteId: [ NOTE ],
					suggestion: {
						type: 'pending-attributes',
						authorId: 3,
						after: { anchor: 'intro' },
					},
				},
			} );
			await accept( payloadOf( [ set( 'anchor', 'intro' ) ] ) );
			expect( errors() ).toEqual( [] );
			expect( attributes().anchor ).toBe( 'intro' );
		} );
	} );

	it( 'clears a value once the proposal to clear it was saved and reloaded', async () => {
		const live = { anchor: 'intro' };
		// The marker and the note's operations, as JSON stores them.
		const { metadata } = JSON.parse(
			JSON.stringify(
				withProposedAttributes( {
					metadata: { noteId: [ NOTE ] },
					liveAttributes: live,
					changes: { anchor: undefined },
					authorId: 3,
				} )
			)
		);
		const operations = JSON.parse(
			JSON.stringify(
				operationsFromMarker( live, metadata.suggestion?.after )
			)
		);
		const { accept, attributes, serialized, errors } = setup( {
			...live,
			metadata,
		} );
		await accept( payloadOf( operations ) );
		expect( errors() ).toEqual( [] );
		expect( attributes().anchor ).toBeUndefined();
		expect( attributes().metadata?.suggestion ).toBeUndefined();
		expect( serialized() ).not.toContain( 'anchor' );
		expect( serialized() ).not.toContain( 'intro' );
	} );

	it( 'applies a style value stored with its ampersand encoded as it was typed', async () => {
		// What KSES stores of `red&position:fixed` for a suggester without
		// `unfiltered_html`. Applied as stored, the entity's `;` would end
		// the declaration and start another.
		const style = { color: { background: 'red&amp;position:fixed' } };
		const { accept, attributes, serialized, errors } = setup( {
			metadata: proposing( { style } ),
		} );
		await accept( payloadOf( [ set( 'style', style ) ] ) );
		expect( errors() ).toEqual( [] );
		expect( attributes().style ).toEqual( {
			color: { background: 'red&position:fixed' },
		} );
		// One declaration once the browser has decoded the attribute.
		expect( serialized() ).toContain(
			'style="background-color:red&amp;position:fixed"'
		);
	} );

	describe( 'when the note came back from the server with its entities encoded', () => {
		// The session that made the suggestion, and a collaborator over
		// sync, still hold the marker as it was typed.
		it( 'accepts a style value, applied as it was typed', async () => {
			const typed = { typography: { fontFamily: 'Smith & Sons, serif' } };
			const { accept, attributes, errors } = setup( {
				metadata: proposing( { style: typed } ),
			} );
			await accept(
				payloadOf( [
					set( 'style', {
						typography: { fontFamily: 'Smith &amp; Sons, serif' },
					} ),
				] )
			);
			expect( errors() ).toEqual( [] );
			expect( attributes().style ).toEqual( typed );
			expect( attributes().metadata.suggestion ).toBeUndefined();
		} );

		it( 'accepts a URL with a query string', async () => {
			const { accept, attributes, errors } = setup( {
				metadata: proposing( { url: '/shop?color=red&size=l' } ),
			} );
			await accept(
				payloadOf( [ set( 'url', '/shop?color=red&amp;size=l' ) ] )
			);
			expect( errors() ).toEqual( [] );
			// The value the reviewer saw, not the one the server kept.
			expect( attributes().url ).toBe( '/shop?color=red&size=l' );
			expect( attributes().metadata.suggestion ).toBeUndefined();
		} );

		it( 'accepts a block name', async () => {
			const { accept, attributes, errors } = setup( {
				metadata: proposing( { metadata: { name: 'Q & A' } } ),
			} );
			await accept(
				payloadOf( [ set( 'metadata', { name: 'Q &amp; A' } ) ] )
			);
			expect( errors() ).toEqual( [] );
			expect( attributes().metadata.name ).toBe( 'Q & A' );
			expect( attributes().metadata.suggestion ).toBeUndefined();
		} );

		it( 'refuses markup where the proposal shown has the same characters as text', async () => {
			const metadata = proposing( { url: '&lt;b&gt;' } );
			const { accept, attributes, saves, errors } = setup( { metadata } );
			await accept( payloadOf( [ set( 'url', '<b>' ) ] ) );
			expect( attributes() ).toEqual( { tagName: 'div', metadata } );
			expect( saves ).toEqual( [] );
			expect( errors() ).toHaveLength( 1 );
		} );

		it( 'checks the value shown, which is the one that lands', async () => {
			// Read as stored, `javascript&colon;` names no protocol.
			const metadata = proposing( { url: 'javascript:alert(1)' } );
			const { accept, attributes, saves, errors } = setup( { metadata } );
			await accept(
				payloadOf( [ set( 'url', 'javascript&colon;alert(1)' ) ] )
			);
			expect( attributes() ).toEqual( { tagName: 'div', metadata } );
			expect( saves ).toEqual( [] );
			expect( errors() ).toEqual( [
				'This suggestion proposes a value that is not allowed here. Reject it to close the note.',
			] );
		} );

		it.each( [
			[
				'markup the note holds as text',
				'<img src=x onerror=alert(1)>',
				'&lt;img src=x onerror=alert(1)&gt;',
			],
			[
				'a link whose protocol the note holds as text',
				'<a href="javascript&colon;alert(1)">x</a>',
				'<a href="javascript&amp;colon;alert(1)">x</a>',
			],
		] )(
			'lands %s as the server stored it',
			async ( _label, shown, kept ) => {
				// A marker reaches a reviewer over sync without being filtered.
				const { accept, attributes, errors } = setup( {
					metadata: proposing( { anchor: shown } ),
				} );
				await accept( payloadOf( [ set( 'anchor', kept ) ] ) );
				expect( errors() ).toEqual( [] );
				expect( attributes().anchor ).toBe( kept );
			}
		);

		it( 'accepts plain text with an angle bracket, applied as it was typed', async () => {
			// A `<` before a space opens no tag.
			const { accept, attributes, errors } = setup( {
				metadata: proposing( { alt: 'Width < height' } ),
			} );
			await accept( payloadOf( [ set( 'alt', 'Width &lt; height' ) ] ) );
			expect( errors() ).toEqual( [] );
			expect( attributes().alt ).toBe( 'Width < height' );
			expect( attributes().metadata.suggestion ).toBeUndefined();
		} );

		it( 'still refuses a value that differs by more than its encoding', async () => {
			const metadata = proposing( { url: '/shop?color=red&size=l' } );
			const { accept, attributes, saves, errors } = setup( { metadata } );
			await accept(
				payloadOf( [ set( 'url', '/shop?color=blue&amp;size=l' ) ] )
			);
			expect( attributes() ).toEqual( { tagName: 'div', metadata } );
			expect( saves ).toEqual( [] );
			expect( errors() ).toHaveLength( 1 );
		} );
	} );

	describe( 'after a reload, when the marker was filtered too', () => {
		// The save filters the marker in the post as KSES filtered the note,
		// so both hold the value encoded.
		it.each( [
			[
				'alt text with an ampersand',
				'alt',
				'Salt &amp; pepper',
				'Salt & pepper',
			],
			[
				'alt text with an angle bracket',
				'alt',
				'Width &lt; height',
				'Width < height',
			],
			[
				'a URL with a query string',
				'url',
				'/shop?a=1&amp;b=2',
				'/shop?a=1&b=2',
			],
			[
				'a block name',
				'metadata',
				{ name: 'Q &amp; A' },
				{ name: 'Q & A' },
			],
		] )(
			'applies %s as it was typed',
			async ( _label, attribute, kept, typed ) => {
				const { accept, attributes, errors } = setup( {
					metadata: proposing( { [ attribute ]: kept } ),
				} );
				await accept( payloadOf( [ set( attribute, kept ) ] ) );
				expect( errors() ).toEqual( [] );
				const landed = attributes();
				expect( landed[ attribute ] ).toEqual(
					attribute === 'metadata'
						? { noteId: [ NOTE ], ...( typed as object ) }
						: typed
				);
				expect( landed.metadata.suggestion ).toBeUndefined();
			}
		);

		it.each( [
			[ 'text that decodes to markup', 'alt', '&lt;b&gt;a&lt;/b&gt;' ],
			[
				'HTML, which spells its text with entities',
				'caption',
				'a &amp;lt; b',
			],
		] )( 'applies %s as stored', async ( _label, attribute, kept ) => {
			const { accept, attributes, errors } = setup( {
				metadata: proposing( { [ attribute ]: kept } ),
			} );
			await accept( payloadOf( [ set( attribute, kept ) ] ) );
			expect( errors() ).toEqual( [] );
			expect( String( attributes()[ attribute ] ) ).toBe( kept );
		} );
	} );

	describe( 'a proposal to reset the block name', () => {
		// The marker and the note's operations, as JSON stores them.
		const stored = ( live: Record< string, any >, changes: any ) => {
			const { metadata } = JSON.parse(
				JSON.stringify(
					withProposedAttributes( {
						metadata: live.metadata,
						liveAttributes: live,
						changes: { metadata: changes },
						authorId: 3,
					} )
				)
			);
			const operations = JSON.parse(
				JSON.stringify(
					operationsFromMarker( live, metadata.suggestion?.after )
				)
			);
			return { metadata, operations };
		};

		it( 'removes the name and keeps the rest of the metadata', async () => {
			const live = {
				metadata: {
					noteId: [ NOTE ],
					name: 'Hero',
					categories: [ 'x' ],
				},
			};
			const { metadata, operations } = stored( live, {
				noteId: [ NOTE ],
				categories: [ 'x' ],
			} );
			const { accept, attributes, errors } = setup( { metadata } );
			await accept( payloadOf( operations ) );
			expect( errors() ).toEqual( [] );
			expect( attributes().metadata ).toEqual( {
				noteId: [ NOTE ],
				categories: [ 'x' ],
			} );
		} );

		it( 'removes the name when it was all the metadata the block had', async () => {
			const live = { metadata: { name: 'Hero' } };
			const { metadata, operations } = stored( live, undefined );
			const { accept, attributes, errors } = setup( {
				metadata: { ...metadata, noteId: [ NOTE ] },
			} );
			await accept( payloadOf( operations ) );
			expect( errors() ).toEqual( [] );
			expect( attributes().metadata?.name ).toBeUndefined();
			expect( attributes().metadata?.suggestion ).toBeUndefined();
		} );

		// A reset riding on each of the other accept paths.
		const reset = { metadata: { name: null } };
		const resetOperations = () =>
			JSON.parse(
				JSON.stringify(
					operationsFromMarker(
						{ metadata: { name: 'Hero' } },
						JSON.parse( JSON.stringify( reset ) )
					)
				)
			);

		it( 'removes the name when nested, leaving the outer suggestion pending', async () => {
			const outer = {
				type: 'pending-attributes',
				authorId: 4,
				commentId: 5,
				after: { anchor: 'top' },
			};
			const { accept, attributes, errors } = setup( {
				metadata: {
					noteId: [ 5, NOTE ],
					name: 'Hero',
					suggestion: {
						...outer,
						nested: [
							{
								type: 'pending-attributes',
								authorId: 3,
								commentId: NOTE,
								after: reset,
							},
						],
					},
				},
			} );
			await accept( payloadOf( resetOperations() ) );
			expect( errors() ).toEqual( [] );
			expect( attributes().metadata ).toEqual( {
				noteId: [ 5, NOTE ],
				suggestion: outer,
			} );
		} );

		it.each( [
			[
				'a suggested insertion',
				{ type: 'pending-insert' },
				{ type: 'block-insert-after', blockName: GROUP },
			],
			[
				'a suggested move',
				{ type: 'pending-move', fromIndex: 0 },
				{
					type: 'block-move',
					blockName: GROUP,
					fromParentClientId: null,
					fromIndex: 0,
					toParentClientId: null,
				},
			],
		] )(
			'removes the name when it rides on %s',
			async ( _label, marker, structural ) => {
				const { accept, attributes, errors } = setup( {
					metadata: {
						noteId: [ NOTE ],
						name: 'Hero',
						suggestion: {
							...marker,
							authorId: 3,
							commentId: NOTE,
							after: reset,
						},
					},
				} );
				await accept(
					payloadOf( [ structural, ...resetOperations() ] )
				);
				expect( errors() ).toEqual( [] );
				expect( attributes().metadata ).toEqual( {
					noteId: [ NOTE ],
				} );
			}
		);
	} );

	describe( 'a value JSON cannot hold', () => {
		// The marker keeps the value until a reload; the note holds what
		// JSON made of it.
		it.each( [
			[ 'undefined', [ 'a', undefined ] ],
			[ 'NaN', [ 'a', NaN ] ],
			[ 'Infinity', [ 'a', Infinity ] ],
		] )(
			'accepts %s in an array, which the note stores as null',
			async ( _label, sizes ) => {
				const { accept, attributes, errors } = setup( {
					metadata: proposing( { sizes } ),
				} );
				await accept(
					payloadOf( [
						set( 'sizes', JSON.parse( JSON.stringify( sizes ) ) ),
					] )
				);
				expect( errors() ).toEqual( [] );
				// What a reload would show.
				expect( attributes().sizes ).toEqual( [ 'a', null ] );
				expect( attributes().metadata.suggestion ).toBeUndefined();
			}
		);

		it( 'still refuses a note that holds null where the proposal shows a value', async () => {
			const metadata = proposing( { sizes: [ 'a', 'b' ] } );
			const { accept, attributes, saves, errors } = setup( { metadata } );
			await accept( payloadOf( [ set( 'sizes', [ 'a', null ] ) ] ) );
			expect( attributes() ).toEqual( { tagName: 'div', metadata } );
			expect( saves ).toEqual( [] );
			expect( errors() ).toHaveLength( 1 );
		} );
	} );

	describe( 'a rich text value the server filtered', () => {
		// KSES rewrites markup it keeps: it sorts attributes and drops a
		// style's last semicolon. The note then spells the marker's markup
		// differently, and the note's spelling lands.
		it.each( [
			[
				'a link with its attributes sorted',
				'<a href="/about" target="_blank" rel="noopener">a</a>',
				'<a href="/about" rel="noopener" target="_blank">a</a>',
			],
			[
				'a text color with its style before its class',
				'<mark style="color:#cf2e2e" class="has-inline-color">a</mark>',
				'<mark class="has-inline-color" style="color:#cf2e2e">a</mark>',
			],
			[
				'an image with its last semicolon dropped',
				'<img src="/a.jpg" style="width: 150px;" alt="">',
				'<img alt="" src="/a.jpg" style="width: 150px">',
			],
			[
				'two declarations joined without a space',
				'<mark style="color: red; background: blue;">a</mark>',
				'<mark style="color: red;background: blue">a</mark>',
			],
		] )( 'accepts %s', async ( _label, shown, kept ) => {
			const { accept, attributes, errors } = setup( {
				metadata: proposing( { alt: shown } ),
			} );
			await accept( payloadOf( [ set( 'alt', kept ) ] ) );
			expect( errors() ).toEqual( [] );
			expect( attributes().alt ).toBe( kept );
			expect( attributes().metadata.suggestion ).toBeUndefined();
		} );

		it.each( [
			[
				'markup the server took something out of',
				'<a href="/about" onclick="x()">a</a>',
				'<a href="/about">a</a>',
			],
			[ 'markup shown as text', '&lt;b&gt;a&lt;/b&gt;', '<b>a</b>' ],
		] )( 'refuses %s', async ( _label, shown, kept ) => {
			const metadata = proposing( { alt: shown } );
			const { accept, attributes, saves, errors } = setup( {
				metadata,
			} );
			await accept( payloadOf( [ set( 'alt', kept ) ] ) );
			expect( attributes() ).toEqual( { tagName: 'div', metadata } );
			expect( saves ).toEqual( [] );
			expect( errors() ).toHaveLength( 1 );
		} );

		it( 'accepts the filtered value once a reload shows it', async () => {
			const kept =
				'<a href="/about" rel="noopener" target="_blank">a</a>';
			const { accept, attributes, errors } = setup( {
				metadata: proposing( { alt: kept } ),
			} );
			await accept( payloadOf( [ set( 'alt', kept ) ] ) );
			expect( errors() ).toEqual( [] );
			expect( attributes().alt ).toBe( kept );
		} );

		it( 'accepts markup the server kept as it was typed', async () => {
			const shown = 'Hello <a href="/about?a=1&amp;b=2">world</a>';
			const { accept, attributes, errors } = setup( {
				metadata: proposing( { alt: shown } ),
			} );
			await accept( payloadOf( [ set( 'alt', shown ) ] ) );
			expect( errors() ).toEqual( [] );
			expect( attributes().alt ).toBe( shown );
		} );
	} );

	it( 'refuses an unsafe value that rides on a suggested insertion', async () => {
		const metadata = {
			noteId: [ NOTE ],
			suggestion: {
				type: 'pending-insert',
				authorId: 3,
				commentId: NOTE,
				after: { tagName: 'script' },
			},
		};
		const { accept, attributes, saves, errors } = setup( { metadata } );
		await accept(
			payloadOf( [
				{ type: 'block-insert-after', blockName: GROUP },
				set( 'tagName', 'script' ),
			] )
		);
		expect( attributes() ).toEqual( { tagName: 'div', metadata } );
		expect( saves ).toEqual( [] );
		expect( errors() ).toHaveLength( 1 );
	} );

	it( 'refuses attribute values that ride on an inline suggestion', async () => {
		// An inline suggestion is a marker in the text and applies no value,
		// so nothing vouches for an attribute operation beside it.
		const { accept, attributes, saves, errors } = setup( {} );
		await accept(
			payloadOf( [
				{ type: 'inline-suggestion', attribute: 'content' },
				set( 'tagName', 'script' ),
			] )
		);
		expect( attributes() ).toEqual( { tagName: 'div' } );
		expect( saves ).toEqual( [] );
		expect( errors() ).toHaveLength( 1 );
	} );

	it( 'refuses an unsafe value nested on another suggestion', async () => {
		const metadata = {
			noteId: [ 5, NOTE ],
			suggestion: {
				type: 'pending-attributes',
				authorId: 4,
				commentId: 5,
				after: { anchor: 'top' },
				nested: [
					{
						type: 'pending-attributes',
						authorId: 3,
						commentId: NOTE,
						after: { tagName: 'iframe' },
					},
				],
			},
		};
		const { accept, attributes, saves, errors } = setup( { metadata } );
		await accept( payloadOf( [ set( 'tagName', 'iframe' ) ] ) );
		expect( attributes() ).toEqual( { tagName: 'div', metadata } );
		expect( saves ).toEqual( [] );
		expect( errors() ).toHaveLength( 1 );
	} );
} );
