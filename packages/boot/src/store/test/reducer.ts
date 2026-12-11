import { describe, expect, it } from 'vitest';
import { reducer } from '../reducer';
import {
	listDocumentFirst,
	recordEditedDocument,
	seedDocumentHistory,
	setOpenView,
} from '../private-actions';

const initialState = reducer( undefined, { type: '@@INIT' } as any );

describe( 'reducer', () => {
	describe( 'rail', () => {
		it( 'starts with no section open', () => {
			expect( initialState.openViewId ).toBe( null );
		} );

		it( 'opens one section at a time', () => {
			const patterns = reducer( initialState, setOpenView( 'patterns' ) );
			const templates = reducer( patterns, setOpenView( 'templates' ) );
			expect( patterns.openViewId ).toBe( 'patterns' );
			expect( templates.openViewId ).toBe( 'templates' );
			expect( reducer( templates, setOpenView( null ) ).openViewId ).toBe(
				null
			);
		} );
	} );

	describe( 'document history', () => {
		const about = { postType: 'page', id: 1 };
		const contact = { postType: 'page', id: 2 };
		const header = { postType: 'wp_template_part', id: 'theme//header' };
		const historyOf = ( state: typeof initialState ) =>
			state.documentHistory.documents;

		it( 'starts empty', () => {
			expect( initialState.documentHistory ).toEqual( {
				documents: [],
				isSeeded: false,
			} );
		} );

		it( 'puts a newly edited document first', () => {
			const first = reducer(
				initialState,
				recordEditedDocument( about )
			);
			const second = reducer( first, recordEditedDocument( header ) );
			expect( historyOf( second ) ).toEqual( [ header, about ] );
		} );

		it( 'leaves a listed document where it is when it is edited again', () => {
			const state = [ about, contact, about ].reduce(
				( current, document ) =>
					reducer( current, recordEditedDocument( document ) ),
				initialState
			);
			expect( historyOf( state ) ).toEqual( [ contact, about ] );
		} );

		it( 'treats a post id as the same document as text or number', () => {
			const state = reducer(
				reducer( initialState, recordEditedDocument( about ) ),
				recordEditedDocument( { postType: 'page', id: '1' } )
			);
			expect( historyOf( state ) ).toEqual( [ about ] );
		} );

		it( 'moves a document chosen to be opened to the front', () => {
			const state = [ about, contact, header ].reduce(
				( current, document ) =>
					reducer( current, recordEditedDocument( document ) ),
				initialState
			);
			expect(
				historyOf(
					reducer(
						state,
						listDocumentFirst( { postType: 'page', id: '1' } )
					)
				)
			).toEqual( [ { postType: 'page', id: '1' }, header, contact ] );
			expect(
				historyOf(
					reducer( initialState, listDocumentFirst( contact ) )
				)
			).toEqual( [ contact ] );
		} );

		it( "adds the site's documents after the ones edited on this visit", () => {
			const edited = reducer(
				initialState,
				recordEditedDocument( contact )
			);
			const seeded = reducer(
				edited,
				seedDocumentHistory( [ about, contact, header, about ] )
			);
			expect( historyOf( seeded ) ).toEqual( [ contact, about, header ] );
			expect( seeded.documentHistory.isSeeded ).toBe( true );
		} );

		it( "reads the site's documents once, so the list keeps its order", () => {
			const seeded = reducer(
				initialState,
				seedDocumentHistory( [ about, contact ] )
			);
			const again = reducer(
				seeded,
				seedDocumentHistory( [ header, contact, about ] )
			);
			expect( historyOf( again ) ).toEqual( [ about, contact ] );
		} );

		it( 'puts a document edited after that ahead of them', () => {
			const seeded = reducer(
				initialState,
				seedDocumentHistory( [ about, contact ] )
			);
			expect(
				historyOf( reducer( seeded, recordEditedDocument( header ) ) )
			).toEqual( [ header, about, contact ] );
		} );
	} );
} );
