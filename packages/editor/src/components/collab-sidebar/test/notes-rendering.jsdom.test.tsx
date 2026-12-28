/**
 * A post can have hundreds of notes. A change to one of them must not render
 * the cards of the others.
 */
import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import {
	RegistryProvider,
	createReduxStore,
	createRegistry,
} from '@wordpress/data';
import { useRef } from '@wordpress/element';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as noticesStore } from '@wordpress/notices';
import { store as preferencesStore } from '@wordpress/preferences';
import { useNoteThreads } from '../hooks';
import { Notes } from '../notes';
import { store as editorStore } from '../../../store';

vi.hoisted( () => {
	globalThis.wpVitest.mockMatchMedia();
} );

const rendered = vi.hoisted( () => [] as number[] );
vi.mock( '../note', () => ( {
	Note: ( { note }: any ) => {
		rendered.push( note.id );
		return <p>{ `${ note.id }: ${ note.status_text }` }</p>;
	},
} ) );
vi.mock( import( '../../suggestion-mode/gate' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	hasNotesSupport: () => true,
} ) );

const POST_ID = 1;
const COUNT = 50;
const comment = ( id: number, parent = 0 ) => ( {
	id,
	parent,
	post: POST_ID,
	type: 'note',
	status: 'hold',
	content: { rendered: '' },
	status_text: 'open',
} );

function Sidebar() {
	const { notes } = useNoteThreads( POST_ID );
	const sidebarRef = useRef< HTMLElement >( null );
	return <Notes notes={ notes } sidebarRef={ sidebarRef } />;
}

describe( 'Notes', () => {
	it( 'renders only the cards whose note changed', async () => {
		const registry = createRegistry();
		[
			noticesStore,
			preferencesStore,
			blockEditorStore,
			editorStore,
		].forEach( ( store: any ) => registry.register( store ) );
		registry.register(
			createReduxStore( 'core', {
				reducer: (
					state: any[] = [
						...Array.from( { length: COUNT }, ( _, index ) =>
							comment( index + 1 )
						),
						comment( COUNT + 1, 3 ),
					],
					{ type, records }: any
				) =>
					type === 'RECEIVE'
						? state.map(
								( item ) =>
									records.find(
										( { id }: any ) => id === item.id
									) ?? item
							)
						: state,
				actions: {
					receive: ( records: any[] ) => ( {
						type: 'RECEIVE',
						records,
					} ),
				},
				selectors: {
					getEntityRecords: ( state: any ) => state,
					getEntityRecordsTotalItems: () => null,
					getEntityRecordsTotalPages: () => null,
					getEntityRecord: () => undefined,
					getCurrentUser: () => null,
				},
			} )
		);
		render(
			<RegistryProvider value={ registry }>
				<Sidebar />
			</RegistryProvider>
		);
		expect( new Set( rendered ).size ).toBe( COUNT + 1 );

		rendered.length = 0;
		await act( async () => {
			( registry.dispatch( 'core' ) as any ).receive( [
				{ ...comment( 7 ), status_text: 'accepted' },
			] );
		} );
		expect( screen.getByText( '7: accepted' ) ).toBeVisible();
		expect( new Set( rendered ) ).toEqual( new Set( [ 7 ] ) );

		// A new version of a reply renders its thread.
		rendered.length = 0;
		await act( async () => {
			( registry.dispatch( 'core' ) as any ).receive( [
				{ ...comment( COUNT + 1, 3 ), status_text: 'edited' },
			] );
		} );
		expect( new Set( rendered ) ).toEqual( new Set( [ 3, COUNT + 1 ] ) );
	} );
} );
