/**
 * Where the focus goes after every suggestion is accepted or rejected.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from '@testing-library/react';
import { useRef, useState } from '@wordpress/element';
import { RegistryProvider, createRegistry } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as noticesStore } from '@wordpress/notices';
import { getSuggestionDecisionState } from '../../suggestion-mode/decision-state';
import { SuggestionBulkActions } from '../suggestion-bulk-actions';

vi.hoisted( () => {
	globalThis.wpVitest.mockMatchMedia();
} );

const provider = vi.hoisted( () => ( { decideAll: vi.fn() } ) );
vi.mock(
	import( '../../suggestion-mode/provider' ),
	async ( importOriginal ) => {
		const original = await importOriginal();
		return {
			...original,
			useSuggestionsProvider: () => provider,
		} as unknown as typeof original;
	}
);
vi.mock( import( '../../suggestion-mode/gate' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	isSuggestionModeEnabled: () => true,
} ) );

const note = ( id: number, status = 'pending' ): any => ( {
	id,
	parent: 0,
	type: 'note',
	status: 'hold',
	author_name: 'Riley',
	meta: {
		_wp_suggestion: JSON.stringify( {
			schemaVersion: 2,
			blockName: 'core/paragraph',
			operations: [
				{
					type: 'inline-suggestion',
					attribute: 'content',
					suggestionType: 'add',
				},
			],
		} ),
		_wp_suggestion_status: status,
	},
} );

function Sidebar( {
	hasList,
	isAnswerLost,
}: {
	hasList: boolean;
	isAnswerLost: boolean;
} ) {
	const [ notes, setNotes ] = useState( [ note( 1 ), note( 2 ) ] );
	const sidebarRef = useRef< HTMLDivElement >( null );
	provider.decideAll.mockImplementation(
		async ( decision: string, threads: any[] ) => {
			const receive = () =>
				setNotes( ( current ) =>
					current.map( ( { id } ) =>
						note( id, `${ decision }-unsaved` )
					)
				);
			if ( isAnswerLost ) {
				// What was saved only shows when the notes are read again.
				// eslint-disable-next-line @wordpress/react-no-unsafe-timeout -- Runs within the test.
				setTimeout( receive, 50 );
				return {
					decided: 0,
					skipped: threads.map( ( thread ) => ( {
						thread,
						reason: 'No answer.',
					} ) ),
				};
			}
			receive();
			return { decided: threads.length, skipped: [] };
		}
	);
	return (
		<div className="interface-complementary-area">
			<input aria-label="Search notes" />
			<SuggestionBulkActions notes={ notes } sidebarRef={ sidebarRef } />
			<div role="tree" ref={ sidebarRef }>
				{ hasList &&
					notes.map( ( { id } ) => (
						<div role="treeitem" tabIndex={ 0 } key={ id }>
							{ `Note ${ id }` }
						</div>
					) ) }
			</div>
		</div>
	);
}

async function decide(
	name: string,
	hasList = true,
	removed: string[] = [],
	isAnswerLost = false
) {
	const registry = createRegistry();
	registry.register( blockEditorStore );
	registry.register( noticesStore );
	removed.forEach( ( id ) =>
		getSuggestionDecisionState( registry ).removedByDecision.add( id )
	);
	render(
		<RegistryProvider value={ registry }>
			<Sidebar hasList={ hasList } isAnswerLost={ isAnswerLost } />
		</RegistryProvider>
	);
	const button = screen.getByRole( 'button', { name } );
	act( () => button.focus() );
	fireEvent.click( button );
	const dialog = await screen.findByRole( 'dialog' );
	fireEvent.click( within( dialog ).getByRole( 'button', { name } ) );
	await waitFor( () =>
		expect(
			screen.queryByRole( 'button', { name } )
		).not.toBeInTheDocument()
	);
}

describe( 'SuggestionBulkActions', () => {
	beforeEach( () => {
		provider.decideAll.mockReset();
	} );

	it.each( [ 'Accept all', 'Reject all' ] )(
		'moves the focus to the first note after %s',
		async ( name ) => {
			await decide( name );
			expect( screen.getByText( 'Note 1' ) ).toHaveFocus();
		}
	);

	it( 'moves the focus to the first note when the answer is lost and the notes turn out decided', async () => {
		await decide( 'Accept all', true, [], true );
		expect( screen.getByText( 'Note 1' ) ).toHaveFocus();
	} );

	it( 'keeps the focus in the sidebar when the filters hide every note', async () => {
		await decide( 'Accept all', false );
		expect(
			screen.getByRole( 'textbox', { name: 'Search notes' } )
		).toHaveFocus();
	} );

	it( 'leaves out a suggestion that another decision removed', async () => {
		await decide( 'Accept all', true, [ '2' ] );
		expect(
			provider.decideAll.mock.calls[ 0 ][ 1 ].map( ( { id }: any ) => id )
		).toEqual( [ 1 ] );
	} );
} );
