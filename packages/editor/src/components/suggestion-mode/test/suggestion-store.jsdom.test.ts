import { describe, expect, it, vi } from 'vitest';
import { createRegistry } from '@wordpress/data';
import {
	createCommentMetaSuggestionStore,
	getSuggestionNote,
} from '../suggestion-store';

const payload = ( operations: any[] ) =>
	JSON.stringify( { schemaVersion: 2, operations } );

const record = ( fields: Record< string, any > = {} ) => ( {
	id: 5,
	post: 7,
	author: 3,
	author_name: 'Ana',
	parent: 0,
	type: 'note',
	status: 'hold',
	...fields,
} );

describe( 'getSuggestionNote', () => {
	it( 'reads a known status', () => {
		expect(
			getSuggestionNote(
				record( { meta: { _wp_suggestion_status: 'applied-unsaved' } } )
			)?.status
		).toBe( 'applied-unsaved' );
		expect(
			getSuggestionNote(
				record( { meta: { _wp_suggestion_status: 'outdated' } } )
			)?.status
		).toBe( 'outdated' );
	} );

	it( 'reads absent, empty and unknown statuses as pending', () => {
		for ( const meta of [
			undefined,
			{},
			{ _wp_suggestion_status: '' },
			{ _wp_suggestion_status: 'someday' },
		] ) {
			expect( getSuggestionNote( record( { meta } ) )?.status ).toBe(
				'pending'
			);
		}
	} );

	it( 'awaits a decision only while open and pending', () => {
		expect( getSuggestionNote( record() )?.awaitingDecision ).toBe( true );
		expect(
			getSuggestionNote( record( { status: 'approved' } ) )
				?.awaitingDecision
		).toBe( false );
		expect(
			getSuggestionNote(
				record( {
					meta: { _wp_suggestion_status: 'rejected-unsaved' },
				} )
			)?.awaitingDecision
		).toBe( false );
	} );

	it( 'parses the payload and reads the record fields', () => {
		const operations = [ { type: 'block-remove' } ];
		expect(
			getSuggestionNote(
				record( {
					meta: {
						_wp_suggestion: payload( operations ),
						_wp_suggestion_decided_by: '9',
						_wp_suggestion_extraction_skipped: true,
					},
				} )
			)
		).toEqual( {
			id: 5,
			postId: 7,
			authorId: 3,
			authorName: 'Ana',
			parentId: 0,
			isNote: true,
			isOpen: true,
			isSuggestion: true,
			status: 'pending',
			awaitingDecision: true,
			payload: { schemaVersion: 2, operations },
			decidedBy: 9,
			isMismatched: false,
			extractionSkipped: true,
		} );
	} );

	it( 'marks a payload it cannot read as a suggestion all the same', () => {
		const note = getSuggestionNote(
			record( { meta: { _wp_suggestion: '{not json' } } )
		);
		expect( note?.isSuggestion ).toBe( true );
		expect( note?.payload ).toBeNull();
	} );

	it( 'gives the same objects for the same record and payload', () => {
		const meta = { _wp_suggestion: payload( [ { type: 'block-move' } ] ) };
		const first = record( { meta } );
		expect( getSuggestionNote( first ) ).toBe( getSuggestionNote( first ) );
		// A refetched record with the same payload keeps the parsed payload.
		const refetched = record( { meta: { ...meta } } );
		expect( getSuggestionNote( refetched )?.payload ).toBe(
			getSuggestionNote( first )?.payload
		);
	} );

	it( 'passes null and undefined through', () => {
		expect( getSuggestionNote( null ) ).toBeNull();
		expect( getSuggestionNote( undefined ) ).toBeUndefined();
	} );
} );

describe( 'createCommentMetaSuggestionStore', () => {
	function setup( records: any[] | null ) {
		const registry: any = createRegistry();
		const invalidateResolution = vi.fn( () => ( { type: 'NOOP' } ) );
		registry.registerStore( 'core', {
			reducer: ( state = {} ) => state,
			actions: { invalidateResolution },
			selectors: {
				getEntityRecords: () => records,
				getEntityRecord: ( _state: any, ...args: any[] ) =>
					records?.find( ( item ) => item.id === args[ 2 ] ),
			},
		} );
		return {
			store: createCommentMetaSuggestionStore( registry ),
			invalidateResolution,
		};
	}

	it( 'lists a post’s notes, keeping the list while the records stay', () => {
		const { store } = setup( [ record(), record( { id: 6, parent: 5 } ) ] );
		const notes = store.getPostSuggestions( 7 );
		expect( notes?.map( ( note ) => note.id ) ).toEqual( [ 5, 6 ] );
		expect( store.getPostSuggestions( 7 ) ).toBe( notes );
	} );

	it( 'answers unknown for replies until the list loads', () => {
		expect( setup( null ).store.hasLoadedReplies( 7, 5 ) ).toBeUndefined();
		const { store } = setup( [ record(), record( { id: 6, parent: 5 } ) ] );
		expect( store.hasLoadedReplies( 7, 5 ) ).toBe( true );
		expect( store.hasLoadedReplies( 7, 6 ) ).toBe( false );
	} );

	it( 'reads a loaded note by id', () => {
		const { store } = setup( [ record() ] );
		expect( store.getSuggestion( 5 )?.authorName ).toBe( 'Ana' );
		expect( store.getSuggestion( 8 ) ).toBeUndefined();
	} );

	it( 'drops the loaded list under the sidebar’s query', () => {
		const { store, invalidateResolution } = setup( [] );
		store.invalidatePostSuggestions( 7 );
		expect( invalidateResolution ).toHaveBeenCalledWith(
			'getEntityRecords',
			[
				'root',
				'comment',
				{ post: 7, type: 'note', status: 'all', per_page: -1 },
			]
		);
	} );
} );
