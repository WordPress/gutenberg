import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RegistryProvider, createRegistry } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as preferencesStore } from '@wordpress/preferences';
import {
	createBlock,
	getBlockTypes,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import { RichTextData } from '@wordpress/rich-text';
import SuggestionActions, {
	SuggestionActionButtons,
	useSuggestionDecision,
} from '../suggestion-actions';
import { registerSuggestionFormat } from '../../inline-suggestions';
import { store as editorStore } from '../../../store';

// The editor store pulls in `@wordpress/viewport`, which reads
// `window.matchMedia` while loading.
vi.hoisted( () => {
	globalThis.wpVitest.mockMatchMedia();
} );

const decisions = vi.hoisted( () => ( {
	applySuggestion: vi.fn( async () => {} ),
	rejectSuggestion: vi.fn( async () => {} ),
} ) );

// The signed-in user, as `/wp/v2/users/me` answers.
const session = vi.hoisted( () => ( { currentUserId: 1 } ) );

vi.mock(
	import( '../../suggestion-mode/provider' ),
	async ( importOriginal ) => {
		const original = await importOriginal();
		return {
			...original,
			useSuggestionsProvider: () => decisions,
		} as unknown as typeof original;
	}
);

vi.mock( import( '@wordpress/api-fetch' ), async ( importOriginal ) => {
	const original = await importOriginal();
	return {
		...original,
		default: vi.fn( async ( { path, parse }: any ) => {
			let body: any = {};
			if ( path?.includes( '/users/me' ) ) {
				body = { id: session.currentUserId };
			} else if ( path?.includes( '/users/5' ) ) {
				body = { id: 5, name: 'Riley' };
			}
			// The entity resolver asks for the raw response.
			return parse === false
				? new window.Response( JSON.stringify( body ) )
				: body;
		} ),
	} as unknown as typeof original;
} );

const BLOCK = 'test/suggestion-actions-block';
const NOTE_ID = 9;
const DECIDER_ID = 5;
const MARKED = `Hello <mark class="wp-suggestion-add" data-suggestion-id="${ NOTE_ID }" data-suggestion-type="add" data-author="2">world</mark>`;

beforeAll( () => {
	registerBlockType( BLOCK, {
		apiVersion: 3,
		title: 'Suggestion actions block',
		category: 'text',
		attributes: {
			content: { type: 'rich-text', source: 'rich-text' },
			metadata: { type: 'object' },
		},
		save: () => null,
	} );
	registerSuggestionFormat();
} );

afterAll( () => {
	getBlockTypes()
		.filter( ( { name } ) => name === BLOCK )
		.forEach( ( { name } ) => unregisterBlockType( name ) );
} );

function Harness( {
	thread,
	onReopen,
}: {
	thread: any;
	onReopen: () => void;
} ) {
	const decision = useSuggestionDecision( thread );
	return (
		<>
			<SuggestionActionButtons decision={ decision } />
			<SuggestionActions
				thread={ thread }
				decision={ decision }
				onReopen={ onReopen }
			/>
		</>
	);
}

async function setup( {
	status,
	commentStatus = 'hold',
	anchored,
	currentUserId = 1,
	extraOperations = [],
	content = anchored ? MARKED : 'Hello world',
	schemaVersion = 2,
	marker,
	isMismatched = false,
}: {
	status?: string;
	commentStatus?: string;
	anchored: boolean;
	currentUserId?: number;
	extraOperations?: object[];
	content?: string;
	schemaVersion?: number;
	marker?: object;
	isMismatched?: boolean;
} ) {
	session.currentUserId = currentUserId;
	const registry = createRegistry();
	registry.register( coreStore );
	registry.register( preferencesStore );
	registry.register( blockEditorStore );
	registry.register( editorStore );
	( registry.dispatch( coreStore ) as any ).receiveCurrentUser( {
		id: currentUserId,
	} );

	const block = createBlock( BLOCK, {
		content: RichTextData.fromHTMLString( content ),
		metadata: {
			noteId: [ NOTE_ID ],
			...( marker && { suggestion: marker } ),
		},
	} );
	registry.dispatch( blockEditorStore ).resetBlocks( [ block ] );

	const thread = {
		id: NOTE_ID,
		parent: 0,
		author: 2,
		status: commentStatus,
		blockClientId: block.clientId,
		meta: {
			_wp_suggestion: JSON.stringify( {
				schemaVersion,
				operations: [
					{
						type: 'inline-suggestion',
						attribute: 'content',
						suggestionType: 'add',
					},
					...extraOperations,
				],
			} ),
			...( status && { _wp_suggestion_status: status } ),
			...( status &&
				status !== 'pending' && {
					_wp_suggestion_decided_by: DECIDER_ID,
				} ),
			_wp_suggestion_mismatch: isMismatched,
		},
	};
	const onReopen = vi.fn();
	render(
		<RegistryProvider value={ registry }>
			<Harness thread={ thread } onReopen={ onReopen } />
		</RegistryProvider>
	);
	// Let the selectors' resolvers settle.
	await waitFor( () =>
		expect(
			( registry.select( coreStore ) as any ).getCurrentUser()?.id
		).toBe( currentUserId )
	);
	return { onReopen };
}

const button = ( name: string ) => screen.queryByRole( 'button', { name } );

describe( 'SuggestionActions states', () => {
	// Deciding is only offered with the Suggestion mode experiment on.
	beforeEach( () => {
		window.__experimentalSuggestionMode = true;
	} );

	it( 'without the experiment: the summary and a hint, nothing to decide with', async () => {
		delete window.__experimentalSuggestionMode;
		await setup( { anchored: true } );

		expect( button( 'Accept suggestion' ) ).toBeNull();
		expect( button( 'Reject suggestion' ) ).toBeNull();
		expect(
			screen.getByText(
				'Turn on the Suggestion Mode experiment to accept or reject this suggestion.'
			)
		).toBeInTheDocument();
	} );

	it( 'without the experiment: a decided suggestion cannot be reopened', async () => {
		delete window.__experimentalSuggestionMode;
		await setup( {
			status: 'outdated',
			commentStatus: 'approved',
			anchored: false,
		} );

		expect( button( 'Reopen' ) ).toBeNull();
	} );

	it( 'pending, anchor present: Accept and Reject', async () => {
		await setup( { anchored: true } );

		expect( button( 'Accept suggestion' ) ).not.toHaveAttribute(
			'aria-disabled'
		);
		expect( button( 'Reject suggestion' ) ).not.toBeNull();
		expect( screen.queryByText( /not saved/ ) ).not.toBeInTheDocument();
	} );

	it( 'pending, all the text of the addition around it: rejecting outdates that one', async () => {
		await setup( {
			anchored: true,
			content: `Hello <mark class="wp-suggestion-add" data-suggestion-id="8" data-suggestion-type="add" data-author="3"><mark class="wp-suggestion-add" data-suggestion-id="${ NOTE_ID }" data-suggestion-type="add" data-author="2">world</mark></mark>`,
		} );

		expect(
			screen.getByText( 'Rejecting also makes 1 suggestion outdated.' )
		).toBeInTheDocument();
		expect( screen.queryByText( /^Includes/ ) ).not.toBeInTheDocument();
	} );

	it( 'decided but not saved: still warns what rejecting outdates', async () => {
		await setup( {
			status: 'applied-unsaved',
			anchored: true,
			content: `Hello <mark class="wp-suggestion-add" data-suggestion-id="8" data-suggestion-type="add" data-author="3"><mark class="wp-suggestion-add" data-suggestion-id="${ NOTE_ID }" data-suggestion-type="add" data-author="2">world</mark></mark>`,
		} );

		expect( button( 'Reject suggestion' ) ).not.toBeNull();
		expect(
			screen.getByText( 'Rejecting also makes 1 suggestion outdated.' )
		).toBeInTheDocument();
	} );

	describe( 'a payload this editor cannot read', () => {
		beforeEach( () => {
			decisions.rejectSuggestion.mockClear();
		} );

		const rejectedOperations = () =>
			( decisions.rejectSuggestion.mock.calls as any[] )[ 0 ][ 0 ].payload
				.operations;

		it( 'says so and offers only Reject', async () => {
			await setup( { anchored: true, schemaVersion: 3 } );

			expect(
				screen.getByText( /made in a newer version of the editor/ )
			).toBeInTheDocument();
			expect( button( 'Accept suggestion' ) ).toBeNull();

			// Rejected by what the content holds: the inline marker.
			fireEvent.click( button( 'Reject suggestion' )! );
			await waitFor( () =>
				expect( decisions.rejectSuggestion ).toHaveBeenCalled()
			);
			expect( rejectedOperations() ).toEqual( [
				{
					type: 'inline-suggestion',
					attribute: 'content',
					suggestionType: 'add',
				},
			] );
		} );

		it( 'rejects a formatting change back to plain text', async () => {
			await setup( {
				anchored: true,
				schemaVersion: 3,
				content: `Hello <mark class="wp-suggestion-format" data-suggestion-id="${ NOTE_ID }" data-suggestion-type="format" data-author="2"><a href="https://example.com">a &lt; b</a></mark>`,
			} );

			fireEvent.click( button( 'Reject suggestion' )! );
			await waitFor( () =>
				expect( decisions.rejectSuggestion ).toHaveBeenCalled()
			);
			expect( rejectedOperations() ).toEqual( [
				expect.objectContaining( {
					suggestionType: 'format',
					beforeHTML: 'a &lt; b',
				} ),
			] );
		} );

		it( 'rejects a block suggestion by its marker', async () => {
			await setup( {
				anchored: false,
				schemaVersion: 3,
				marker: { type: 'pending-insert', commentId: NOTE_ID },
			} );

			fireEvent.click( button( 'Reject suggestion' )! );
			await waitFor( () =>
				expect( decisions.rejectSuggestion ).toHaveBeenCalled()
			);
			expect( rejectedOperations() ).toEqual( [
				expect.objectContaining( { type: 'block-insert-after' } ),
			] );
		} );

		it( 'can be rejected again when the first time was not saved', async () => {
			await setup( {
				status: 'rejected-unsaved',
				anchored: true,
				schemaVersion: 3,
			} );

			expect( button( 'Reject suggestion' ) ).not.toBeNull();
		} );

		it( 'reads as rejected once its marker is gone', async () => {
			await setup( {
				status: 'rejected',
				commentStatus: 'approved',
				anchored: false,
				schemaVersion: 3,
			} );

			expect( screen.getByText( 'Rejected' ) ).toBeInTheDocument();
			expect( button( 'Reject suggestion' ) ).toBeNull();
		} );
	} );

	it( 'pending, anchor absent: Accept is disabled, Reject stays', async () => {
		await setup( { anchored: false } );

		await waitFor( () =>
			expect( button( 'Accept suggestion' ) ).toHaveAttribute(
				'aria-disabled',
				'true'
			)
		);
		expect(
			screen.getByText( /no longer in the post/ )
		).toBeInTheDocument();
		expect( button( 'Reject suggestion' ) ).not.toHaveAttribute(
			'aria-disabled'
		);
		expect( button( 'Accept again' ) ).toBeNull();

		fireEvent.click( button( 'Accept suggestion' )! );
		expect( decisions.applySuggestion ).not.toHaveBeenCalled();
	} );

	it( 'decided but not saved, anchor present: pending again, with a hint', async () => {
		await setup( { status: 'applied-unsaved', anchored: true } );

		expect( button( 'Accept suggestion' ) ).not.toBeNull();
		expect( button( 'Reject suggestion' ) ).not.toBeNull();
		expect(
			await screen.findByText(
				'Riley accepted this suggestion, but the post was not saved.'
			)
		).toBeInTheDocument();
	} );

	it( 'names the current user as "You"', async () => {
		await setup( {
			status: 'rejected-unsaved',
			anchored: true,
			currentUserId: DECIDER_ID,
		} );

		expect(
			screen.getByText(
				'You rejected this suggestion, but the post was not saved.'
			)
		).toBeInTheDocument();
	} );

	it( 'decided but not saved, anchor absent: asks for a save, no buttons', async () => {
		await setup( { status: 'applied-unsaved', anchored: false } );

		expect( screen.getByText( 'Accepted' ) ).toBeInTheDocument();
		expect(
			screen.getByText( 'Save the post to keep this decision.' )
		).toBeInTheDocument();
		expect( button( 'Accept suggestion' ) ).toBeNull();
		expect( button( 'Reject suggestion' ) ).toBeNull();
	} );

	it.each( [
		[
			'applied-unsaved',
			'Accepted, but the saved post does not have the change.',
		],
		[ 'rejected-unsaved', 'Rejected, but the saved post has the change.' ],
	] )(
		'%s, but the saved post holds the opposite: says so and offers Reopen',
		async ( status, message ) => {
			const { onReopen } = await setup( {
				status,
				anchored: false,
				isMismatched: true,
			} );

			expect( screen.getByText( message ) ).toBeInTheDocument();
			expect(
				screen.queryByText( 'Save the post to keep this decision.' )
			).not.toBeInTheDocument();
			expect( button( 'Accept suggestion' ) ).toBeNull();
			expect( button( 'Reject suggestion' ) ).toBeNull();
			fireEvent.click( button( 'Reopen' )! );
			expect( onReopen ).toHaveBeenCalled();
		}
	);

	it( 'final, anchor present: Accept again, Reject again and Reopen', async () => {
		const { onReopen } = await setup( {
			status: 'applied',
			commentStatus: 'approved',
			anchored: true,
		} );

		expect(
			screen.getByText( 'Accepted, but the change is not in the post.' )
		).toBeInTheDocument();
		expect( button( 'Accept suggestion' ) ).toBeNull();

		fireEvent.click( button( 'Accept again' )! );
		expect( decisions.applySuggestion ).toHaveBeenCalledWith(
			expect.objectContaining( { commentId: NOTE_ID } )
		);
		await waitFor( () =>
			expect(
				button( 'Reject again' )?.getAttribute( 'aria-disabled' )
			).not.toBe( 'true' )
		);
		fireEvent.click( button( 'Reject again' )! );
		expect( decisions.rejectSuggestion ).toHaveBeenCalledWith(
			expect.objectContaining( { commentId: NOTE_ID } )
		);
		await waitFor( () =>
			expect(
				button( 'Reopen' )?.getAttribute( 'aria-disabled' )
			).not.toBe( 'true' )
		);
		fireEvent.click( button( 'Reopen' )! );
		expect( onReopen ).toHaveBeenCalled();
	} );

	it( 'final, anchor present, block changed since: Accept again asks first', async () => {
		decisions.applySuggestion.mockClear();
		await setup( {
			status: 'applied',
			commentStatus: 'approved',
			anchored: true,
			// The block's `align` has moved off the captured baseline.
			extraOperations: [
				{
					type: 'attribute-set',
					attribute: 'align',
					before: 'left',
					after: 'right',
				},
			],
		} );

		fireEvent.click( button( 'Accept again' )! );
		expect( decisions.applySuggestion ).not.toHaveBeenCalled();
		fireEvent.click(
			await screen.findByRole( 'button', { name: 'Accept anyway' } )
		);
		expect( decisions.applySuggestion ).toHaveBeenCalledWith(
			expect.objectContaining( { commentId: NOTE_ID } )
		);
		await waitFor( () =>
			expect(
				button( 'Accept again' )?.getAttribute( 'aria-disabled' )
			).not.toBe( 'true' )
		);
	} );

	it( 'final rejection, anchor present: says the suggestion is still there', async () => {
		await setup( {
			status: 'rejected',
			commentStatus: 'approved',
			anchored: true,
		} );

		expect(
			screen.getByText(
				'Rejected, but the suggestion is still in the post.'
			)
		).toBeInTheDocument();
	} );

	it( 'final, anchor absent: the decision only', async () => {
		await setup( {
			status: 'applied',
			commentStatus: 'approved',
			anchored: false,
		} );

		expect( screen.getByText( 'Accepted' ) ).toBeInTheDocument();
		expect( button( 'Accept again' ) ).toBeNull();
		expect( button( 'Reopen' ) ).toBeNull();
		expect( button( 'Accept suggestion' ) ).toBeNull();
	} );

	it( 'outdated: says why, and can be reopened', async () => {
		const { onReopen } = await setup( {
			status: 'outdated',
			commentStatus: 'approved',
			anchored: false,
		} );

		expect(
			screen.getByText( 'No longer applies - the text was removed.' )
		).toBeInTheDocument();
		expect( button( 'Accept suggestion' ) ).toBeNull();
		fireEvent.click( button( 'Reopen' )! );
		expect( onReopen ).toHaveBeenCalled();
	} );
} );

describe( 'SuggestionActions summary of a removed block', () => {
	/*
	 * A removal that was applied and saved: the note is final and its block
	 * is no longer in the post.
	 */
	async function setupRemoved( operation: Record< string, unknown > ) {
		const registry = createRegistry();
		registry.register( coreStore );
		registry.register( preferencesStore );
		registry.register( blockEditorStore );
		registry.register( editorStore );
		( registry.dispatch( coreStore ) as any ).receiveCurrentUser( {
			id: 1,
		} );
		registry
			.dispatch( blockEditorStore )
			.resetBlocks( [
				createBlock( BLOCK, { content: 'Another block' } ),
			] );
		const thread = {
			id: NOTE_ID,
			parent: 0,
			author: 2,
			status: 'approved',
			meta: {
				_wp_suggestion: JSON.stringify( {
					schemaVersion: 2,
					blockName: BLOCK,
					operations: [
						{
							type: 'block-remove',
							clientId: 'gone',
							blockName: BLOCK,
							...operation,
						},
					],
				} ),
				_wp_suggestion_status: 'applied',
			},
		};
		render(
			<RegistryProvider value={ registry }>
				<Harness thread={ thread } onReopen={ vi.fn() } />
			</RegistryProvider>
		);
		await waitFor( () =>
			expect(
				( registry.select( coreStore ) as any ).getCurrentUser()?.id
			).toBe( 1 )
		);
	}

	it( 'shows the excerpt the payload carries', async () => {
		await setupRemoved( { excerpt: 'The paragraph that was removed' } );
		expect(
			screen.getByText( /“The paragraph that was removed”/ )
		).toBeVisible();
	} );

	it( 'still reads the block an older payload carries', async () => {
		await setupRemoved( {
			block: {
				clientId: 'gone',
				name: BLOCK,
				attributes: { content: 'Text from the <em>old</em> snapshot' },
				innerBlocks: [],
			},
		} );
		expect(
			screen.getByText( /“Text from the old snapshot”/ )
		).toBeVisible();
	} );
} );
