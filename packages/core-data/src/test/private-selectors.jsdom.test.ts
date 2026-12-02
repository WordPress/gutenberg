import { describe, expect, it, vi } from 'vitest';
import deepFreeze from 'deep-freeze';
import {
	getEntityActionsConfig,
	getFieldsConfig,
	getTemplateItem,
	getUndoManager,
} from '../private-selectors';
import type { State } from '../selectors';

type DeepPartial< T > = T extends ( ...args: Array< never > ) => unknown
	? T
	: T extends object
		? { [ K in keyof T ]?: DeepPartial< T[ K ] > }
		: T;

/**
 * Types a state that holds only the fields the selector under test reads.
 *
 * @param value The partial state.
 */
function partialState( value: DeepPartial< State > ): State {
	return value as State;
}

/**
 * Freezes a partial state to catch mutations, keeping it writable to the
 * type checker as the selector under test expects.
 *
 * @param value The partial state.
 */
function frozenState( value: DeepPartial< State > ): State {
	return deepFreeze( value ) as State;
}

describe( 'getUndoManager', () => {
	it( 'returns the undo manager held in state', () => {
		const undoManager = {
			addRecord: vi.fn(),
			hasRedo: vi.fn(),
			hasUndo: vi.fn(),
			redo: vi.fn(),
			undo: vi.fn(),
		};

		expect( getUndoManager( partialState( { undoManager } ) ) ).toBe(
			undoManager
		);
	} );
} );

describe( 'getFieldsConfig', () => {
	it( 'returns undefined until the fields of the entity are received', () => {
		const state = frozenState( { fieldsConfigs: {} } );

		expect( getFieldsConfig( state, 'postType', 'page' ) ).toBeUndefined();
	} );

	it( 'returns the received fields of the entity', () => {
		const config = { kind: 'postType', name: 'page', fields: [] };
		const state = frozenState( {
			fieldsConfigs: { postType: { page: config } },
		} );

		expect( getFieldsConfig( state, 'postType', 'page' ) ).toBe( config );
		expect( getFieldsConfig( state, 'postType', 'post' ) ).toBeUndefined();
	} );
} );

describe( 'getEntityActionsConfig', () => {
	it( 'returns undefined until the actions of the entity are received', () => {
		const state = partialState( { entityActionsConfigs: {} } );

		expect(
			getEntityActionsConfig( state, 'postType', 'page' )
		).toBeUndefined();
	} );

	it( 'returns the received actions of the entity', () => {
		const config = { kind: 'postType', name: 'page', actions: [] };
		const state = partialState( {
			entityActionsConfigs: { postType: { page: config } },
		} );

		expect( getEntityActionsConfig( state, 'postType', 'page' ) ).toBe(
			config
		);
		expect(
			getEntityActionsConfig( state, 'postType', 'post' )
		).toBeUndefined();
	} );
} );

describe( 'getTemplateItem', () => {
	const state = {} as State;

	function setupRegistry( {
		records,
		isResolved = true,
		areConfigsLoaded = true,
		areConfigsResolved = true,
		isCustom = false,
		isTemplateLoaded = true,
		hasSlug = true,
	}: {
		records?: Array< { id: number } >;
		isResolved?: boolean;
		areConfigsLoaded?: boolean;
		areConfigsResolved?: boolean;
		isCustom?: boolean;
		isTemplateLoaded?: boolean;
		hasSlug?: boolean;
	} = {} ) {
		const getEntityRecords = vi.fn( () => records );
		( getTemplateItem as any ).registry = {
			select: () => ( {
				// The tests use the template's slug as its ID.
				getEntityRecord: (
					kind: string,
					name: string,
					templateId: string
				) =>
					isTemplateLoaded
						? {
								slug: hasSlug ? templateId : undefined,
								is_custom: isCustom,
							}
						: undefined,
				getEntitiesConfig: () =>
					areConfigsLoaded
						? [ 'post', 'page', 'book', 'book-review' ].map(
								( name ) => ( { name } )
							)
						: [],
				getEntityRecords,
				hasFinishedResolution: ( selectorName: string ) =>
					selectorName === 'getEntitiesConfig'
						? areConfigsResolved
						: isResolved,
			} ),
		};
		return getEntityRecords;
	}

	it.each( [
		[ 'page', 'page' ],
		[ 'single', 'post' ],
		[ 'single-book', 'book' ],
	] )( 'reads the post type from %s', ( slug, postType ) => {
		const getEntityRecords = setupRegistry();
		expect( getTemplateItem( state, slug ) ).toEqual( { postType } );
		expect( getEntityRecords ).not.toHaveBeenCalled();
	} );

	it.each( [
		[ 'page-about', 'page', 'about' ],
		// There's no fallback to the page ID: `42` is a slug.
		[ 'page-42', 'page', '42' ],
		[ 'single-post-hello-world', 'post', 'hello-world' ],
		[ 'single-book-review-dune', 'book-review', 'dune' ],
	] )( 'finds the item %s is for', ( slug, postType, itemSlug ) => {
		const getEntityRecords = setupRegistry( { records: [ { id: 7 } ] } );
		expect( getTemplateItem( state, slug ) ).toEqual( {
			postType,
			postId: 7,
		} );
		expect( getEntityRecords ).toHaveBeenCalledWith( 'postType', postType, {
			slug: itemSlug,
			status: [ 'publish', 'future', 'draft', 'pending', 'private' ],
			per_page: 1,
		} );
	} );

	it.each( [ 'page-wide', 'page-no-title' ] )(
		'returns an empty object for the custom template %s',
		( slug ) => {
			const getEntityRecords = setupRegistry( {
				records: [ { id: 7 } ],
				isCustom: true,
			} );
			expect( getTemplateItem( state, slug ) ).toEqual( {} );
			expect( getEntityRecords ).not.toHaveBeenCalled();
		}
	);

	it( 'returns an empty object for a template with no slug', () => {
		setupRegistry( { hasSlug: false } );
		expect( getTemplateItem( state, 'any-id' ) ).toEqual( {} );
	} );

	it( 'returns undefined while the template is loading', () => {
		setupRegistry( { isTemplateLoaded: false } );
		expect( getTemplateItem( state, 'page-about' ) ).toBeUndefined();
	} );

	it( 'returns undefined while the item is being looked up', () => {
		setupRegistry( { isResolved: false } );
		expect( getTemplateItem( state, 'page-about' ) ).toBeUndefined();
	} );

	it( 'returns undefined until the post types have loaded', () => {
		setupRegistry( {
			areConfigsLoaded: false,
			areConfigsResolved: false,
		} );
		expect( getTemplateItem( state, 'single-book' ) ).toBeUndefined();
	} );

	it( 'reads loaded post types even if their resolution is not marked finished', () => {
		setupRegistry( { areConfigsResolved: false } );
		expect( getTemplateItem( state, 'single-book' ) ).toEqual( {
			postType: 'book',
		} );
	} );

	it( 'returns an empty object when loading the post types failed', () => {
		setupRegistry( { areConfigsLoaded: false } );
		expect( getTemplateItem( state, 'single-book' ) ).toEqual( {} );
	} );

	it.each( [
		[ 'no item has the slug', [] ],
		[ 'the request failed', undefined ],
	] )( 'returns only the post type when %s', ( _, records ) => {
		setupRegistry( { records } );
		expect( getTemplateItem( state, 'page-about' ) ).toEqual( {
			postType: 'page',
		} );
	} );

	it.each( [ 'index', 'category-news', 'single-movie-alien' ] )(
		'returns an empty object for %s',
		( slug ) => {
			setupRegistry();
			expect( getTemplateItem( state, slug ) ).toEqual( {} );
		}
	);

	it( 'returns the same object while the item does not change', () => {
		setupRegistry( { records: [ { id: 7 } ] } );
		expect( getTemplateItem( state, 'page-about' ) ).toBe(
			getTemplateItem( state, 'page-about' )
		);
	} );

	it( 'returns the same empty object for templates with no item', () => {
		setupRegistry();
		expect( getTemplateItem( state, 'index' ) ).toBe(
			getTemplateItem( state, 'category-news' )
		);
	} );

	it( 'returns the item once the lookup finishes', () => {
		let isResolved = false;
		const records: Array< { id: number } > = [];
		( getTemplateItem as any ).registry = {
			select: () => ( {
				getEntityRecord: (
					kind: string,
					name: string,
					id: string
				) => ( {
					slug: id,
					is_custom: false,
				} ),
				getEntityRecords: () => records,
				hasFinishedResolution: () => isResolved,
			} ),
		};
		expect( getTemplateItem( state, 'page-about' ) ).toBeUndefined();
		isResolved = true;
		records.push( { id: 7 } );
		expect( getTemplateItem( state, 'page-about' ) ).toEqual( {
			postType: 'page',
			postId: 7,
		} );
	} );
} );
