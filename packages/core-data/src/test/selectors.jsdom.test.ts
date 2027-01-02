import { afterEach, describe, expect, it, vi } from 'vitest';
import deepFreeze from 'deep-freeze';
import {
	getEntityRecord,
	hasEntityRecord,
	hasEntityRecords,
	getEntityRecords,
	getRawEntityRecord,
	__experimentalGetDirtyEntityRecords,
	__experimentalGetEntitiesBeingSaved,
	getEntityRecordNonTransientEdits,
	getEmbedPreview,
	isPreviewEmbedFallback,
	canUser,
	getAutosave,
	getAutosaves,
	getCurrentUser,
	getRevisions,
	getRevision,
	hasRevision,
	hasUndo,
	hasRedo,
	getEntityFieldsConfig,
	getEntityActionsConfig,
	getViewConfig,
} from '../selectors';
import { getEntitySyncManager } from '../entity-sync';
import type { EntitySyncManager } from '../entity-sync';
import type { State } from '../selectors';

type DeepPartial< T > = { [ K in keyof T ]?: DeepPartial< T[ K ] > };

/**
 * A state fixture holding only the fields the selector under test reads. The
 * entity configs and records are left unchecked: the store keys queried items
 * by the `default` context and holds whole configs, which `State` does not
 * describe.
 */
type StateFixture = DeepPartial< Omit< State, 'entities' | 'viewConfigs' > > & {
	entities?: { config?: Array< object >; records?: object };
	viewConfigs?: State[ 'viewConfigs' ];
};

/**
 * Types a state fixture that holds only the fields the selector under test
 * reads.
 *
 * @param value The state fixture.
 */
function partialState( value: StateFixture ): State {
	return value as State;
}

/**
 * Freezes a state fixture to catch mutations, typed as `partialState` is.
 *
 * @param value The state fixture.
 */
function frozenState( value: StateFixture ): State {
	return deepFreeze( value ) as State;
}

vi.mock( import( '../entity-sync' ), () => ( {
	getEntitySyncManager: vi.fn(),
} ) );

describe( 'hasUndo/hasRedo', () => {
	afterEach( () => {
		vi.mocked( getEntitySyncManager ).mockReset();
	} );

	it( 'reads undo availability from the undo manager, also when an entity sync manager is registered', () => {
		const undoManager = {
			hasUndo: vi.fn( () => true ),
			hasRedo: vi.fn( () => false ),
		};
		vi.mocked( getEntitySyncManager ).mockReturnValue(
			// The stub provides only what the selectors use.
			{
				undoHistory: {
					undo: vi.fn(),
					redo: vi.fn(),
					stopCapturing: vi.fn(),
					clearRedo: vi.fn(),
				},
			} as unknown as EntitySyncManager
		);

		const state = partialState( { undoManager } );

		expect( hasUndo( state ) ).toBe( true );
		expect( hasRedo( state ) ).toBe( false );
		expect( undoManager.hasUndo ).toHaveBeenCalled();
		expect( undoManager.hasRedo ).toHaveBeenCalled();
	} );
} );

describe( 'getEntityRecord', () => {
	describe( 'normalizing Post ID passed as recordKey', () => {
		it( 'normalizes any Post ID recordKey argument to a Number via `normalizeArgs` method', async () => {
			// `getEntityRecord` defines how it normalizes its arguments.
			const normalized = getEntityRecord.normalizeArgs!( [
				'postType',
				'some_post',
				'123',
			] );
			expect( normalized ).toEqual( [ 'postType', 'some_post', 123 ] );
		} );

		it( 'does not normalize recordKey argument unless it is a Post ID', async () => {
			// `getEntityRecord` defines how it normalizes its arguments.
			const normalized = getEntityRecord.normalizeArgs!( [
				'postType',
				'some_post',
				'i-am-a-slug-with-a-number-123',
			] );
			expect( normalized ).toEqual( [
				'postType',
				'some_post',
				'i-am-a-slug-with-a-number-123',
			] );
		} );
	} );

	it( 'should return undefined for unknown entity kind, name', () => {
		const state = frozenState( {
			entities: {
				records: {
					root: {
						postType: {
							queriedData: {
								items: {},
								itemIsComplete: {},
								queries: {},
							},
						},
					},
				},
			},
		} );
		expect( getEntityRecord( state, 'foo', 'bar', 'baz' ) ).toBeUndefined();
	} );

	it( 'should return undefined for unknown record’s key', () => {
		const state = frozenState( {
			entities: {
				records: {
					root: {
						postType: {
							queriedData: {
								items: {},
								itemIsComplete: {},
								queries: {},
							},
						},
					},
				},
			},
		} );
		expect(
			getEntityRecord( state, 'root', 'postType', 'post' )
		).toBeUndefined();
	} );

	it( 'should return a record by key', () => {
		const state = frozenState( {
			entities: {
				records: {
					root: {
						postType: {
							queriedData: {
								items: {
									default: {
										post: { slug: 'post' },
									},
								},
								itemIsComplete: {
									default: {
										post: true,
									},
								},
								queries: {},
							},
						},
					},
				},
			},
		} );
		expect( getEntityRecord( state, 'root', 'postType', 'post' ) ).toEqual(
			{
				slug: 'post',
			}
		);
	} );

	it( 'should return undefined if no item received, filtered item requested', () => {
		const state = frozenState( {
			entities: {
				records: {
					root: {
						postType: {
							queriedData: {
								items: {},
								itemIsComplete: {},
								queries: {},
							},
						},
					},
				},
			},
		} );

		expect(
			getEntityRecord( state, 'root', 'postType', 'post', {
				_fields: 'content',
			} )
		).toBeUndefined();
	} );

	it( 'should return filtered item if incomplete item received, filtered item requested', () => {
		const state = frozenState( {
			entities: {
				records: {
					root: {
						postType: {
							queriedData: {
								items: {
									default: {
										post: {
											content: 'chicken',
											author: 'bob',
										},
									},
								},
								itemIsComplete: {},
								queries: {},
							},
						},
					},
				},
			},
		} );

		expect(
			getEntityRecord( state, 'root', 'postType', 'post', {
				_fields: 'content',
			} )
		).toEqual( { content: 'chicken' } );
	} );

	it( 'should return undefined if incomplete item received, complete item requested', () => {
		const state = frozenState( {
			entities: {
				records: {
					root: {
						postType: {
							queriedData: {
								items: {
									default: {
										post: {
											content: 'chicken',
											author: 'bob',
										},
									},
								},
								itemIsComplete: {},
								queries: {},
							},
						},
					},
				},
			},
		} );

		expect(
			getEntityRecord( state, 'root', 'postType', 'post', {
				context: 'default',
			} )
		).toBeUndefined();
	} );

	it( 'should return filtered item if complete item received, filtered item requested', () => {
		const state = frozenState( {
			entities: {
				records: {
					postType: {
						post: {
							queriedData: {
								items: {
									default: {
										1: {
											id: 1,
											content: 'chicken',
											author: 'bob',
										},
									},
								},
								itemIsComplete: {
									default: {
										1: true,
									},
								},
								queries: {},
							},
						},
					},
				},
			},
		} );
		expect(
			getEntityRecord( state, 'postType', 'post', 1, {
				_fields: 'content',
			} )
		).toEqual( { content: 'chicken' } );
	} );

	it( 'should work well for nested fields properties', () => {
		const state = frozenState( {
			entities: {
				records: {
					root: {
						postType: {
							queriedData: {
								items: {
									default: {
										post: {
											foo: undefined,
										},
									},
								},
								itemIsComplete: {
									default: {
										post: true,
									},
								},
								queries: {},
							},
						},
					},
				},
			},
		} );
		expect(
			getEntityRecord( state, 'root', 'postType', 'post', {
				_fields: [ 'foo.bar' ],
			} )
		).toEqual( {
			foo: {
				bar: undefined,
			},
		} );
	} );

	it( 'should return the same filtered item for equivalent queries', () => {
		const state = frozenState( {
			entities: {
				records: {
					postType: {
						post: {
							queriedData: {
								items: {
									default: {
										1: {
											id: 1,
											title: { raw: 'chicken' },
											author: 'bob',
										},
									},
								},
								itemIsComplete: { default: { 1: true } },
								queries: {},
							},
						},
					},
				},
			},
		} );

		const first = getEntityRecord( state, 'postType', 'post', 1, {
			_fields: 'id,title.raw',
		} );
		const second = getEntityRecord( state, 'postType', 'post', 1, {
			_fields: 'id,title.raw',
		} );
		// The array form is equivalent to the comma-separated string.
		const third = getEntityRecord( state, 'postType', 'post', 1, {
			_fields: [ 'id', 'title.raw' ],
		} );

		expect( second ).toBe( first );
		expect( third ).toBe( first );
		expect( first ).toEqual( { id: 1, title: { raw: 'chicken' } } );
	} );

	it( 'should not reuse a cached item across different field sets', () => {
		const state = frozenState( {
			entities: {
				records: {
					postType: {
						post: {
							queriedData: {
								items: {
									default: {
										1: { id: 1, content: 'chicken' },
									},
								},
								itemIsComplete: { default: { 1: true } },
								queries: {},
							},
						},
					},
				},
			},
		} );

		expect(
			getEntityRecord( state, 'postType', 'post', 1, { _fields: 'id' } )
		).toEqual( { id: 1 } );
		expect(
			getEntityRecord( state, 'postType', 'post', 1, {
				_fields: 'content',
			} )
		).toEqual( { content: 'chicken' } );
	} );

	it( 'should not return a stale filtered item when the record changes', () => {
		const stateWithContent = ( content: string ) =>
			frozenState( {
				entities: {
					records: {
						postType: {
							post: {
								queriedData: {
									items: {
										default: { 1: { id: 1, content } },
									},
									itemIsComplete: { default: { 1: true } },
									queries: {},
								},
							},
						},
					},
				},
			} );

		expect(
			getEntityRecord(
				stateWithContent( 'chicken' ),
				'postType',
				'post',
				1,
				{ _fields: 'content' }
			)
		).toEqual( { content: 'chicken' } );
		expect(
			getEntityRecord(
				stateWithContent( 'ribs' ),
				'postType',
				'post',
				1,
				{
					_fields: 'content',
				}
			)
		).toEqual( { content: 'ribs' } );
	} );
} );

describe( 'hasEntityRecord', () => {
	it( 'returns false if entity record has not been received', () => {
		const state = frozenState( {
			entities: {
				records: {
					postType: {
						post: {
							queriedData: {
								items: {},
								itemIsComplete: {},
								queries: {},
							},
						},
					},
				},
			},
		} );
		expect( hasEntityRecord( state, 'postType', 'post', 1 ) ).toBe( false );
	} );

	it( 'returns true when full record exists and no fields query', () => {
		const state = frozenState( {
			entities: {
				records: {
					postType: {
						post: {
							queriedData: {
								items: {
									default: {
										1: { id: 1, content: 'hello' },
									},
								},
								itemIsComplete: {
									default: {
										1: true,
									},
								},
								queries: {},
							},
						},
					},
				},
			},
		} );
		expect( hasEntityRecord( state, 'postType', 'post', 1 ) ).toBe( true );
	} );

	it( 'returns true when requested fields exist on the item', () => {
		const state = frozenState( {
			entities: {
				records: {
					postType: {
						post: {
							queriedData: {
								items: {
									default: {
										1: {
											id: 1,
											content: 'chicken',
											title: { raw: 'egg' },
											author: 'bob',
										},
									},
								},
								itemIsComplete: {
									default: {
										1: true,
									},
								},
								queries: {},
							},
						},
					},
				},
			},
		} );
		expect(
			hasEntityRecord( state, 'postType', 'post', 1, {
				_fields: [ 'id', 'content' ],
			} )
		).toBe( true );
		// Test nested field.
		expect(
			hasEntityRecord( state, 'postType', 'post', 1, {
				_fields: [ 'id', 'title.raw' ],
			} )
		).toBe( true );
	} );

	it( 'returns false when a requested fields are missing', () => {
		const state = frozenState( {
			entities: {
				records: {
					postType: {
						post: {
							queriedData: {
								items: {
									default: {
										1: { id: 1, author: 'bob' },
									},
								},
								itemIsComplete: {
									default: {
										1: true,
									},
								},
								queries: {},
							},
						},
					},
				},
			},
		} );
		expect(
			hasEntityRecord( state, 'postType', 'post', 1, {
				_fields: [ 'id', 'content' ],
			} )
		).toBe( false );
		// Test nested field.
		expect(
			hasEntityRecord( state, 'postType', 'post', 1, {
				_fields: [ 'id', 'title.raw' ],
			} )
		).toBe( false );
	} );
} );

describe( 'hasEntityRecords', () => {
	it( 'returns false if entity records have not been received', () => {
		const state = frozenState( {
			entities: {
				records: {
					root: {
						postType: {
							queriedData: {
								items: {},
								itemIsComplete: {},
								queries: {},
							},
						},
					},
				},
			},
		} );

		expect( hasEntityRecords( state, 'root', 'postType' ) ).toBe( false );
	} );

	it( 'returns false if the entity configuration is not known', () => {
		const state = frozenState( {
			entities: {
				records: {},
			},
		} );

		expect( hasEntityRecords( state, 'root', 'postType' ) ).toBe( false );
	} );

	it( 'returns true if entity records have been received', () => {
		const state = frozenState( {
			entities: {
				records: {
					root: {
						postType: {
							queriedData: {
								items: {
									default: {
										post: { slug: 'post' },
										page: { slug: 'page' },
									},
								},
								itemIsComplete: {
									default: {
										post: true,
										page: true,
									},
								},
								queries: {
									default: {
										'': { itemIds: [ 'post', 'page' ] },
									},
								},
							},
						},
					},
				},
			},
		} );

		expect( hasEntityRecords( state, 'root', 'postType' ) ).toBe( true );
	} );
} );

describe( 'getRawEntityRecord', () => {
	const data = {
		someKind: {
			someName: {
				queriedData: {
					items: {
						default: {
							post: {
								title: {
									raw: { html: '<h1>post</h1>' },
									rendered:
										'<div id="post"><h1>rendered post</h1></div>',
								},
							},
						},
					},
					itemIsComplete: {
						default: {
							post: true,
						},
					},
					queries: {},
				},
			},
		},
	};

	it( 'should preserve the structure of `raw` field by default', () => {
		const state = frozenState( {
			entities: {
				config: [
					{
						kind: 'someKind',
						name: 'someName',
					},
				],
				records: { ...data },
			},
		} );
		expect(
			getRawEntityRecord( state, 'someKind', 'someName', 'post' )
		).toEqual( {
			title: {
				raw: { html: '<h1>post</h1>' },
				rendered: '<div id="post"><h1>rendered post</h1></div>',
			},
		} );
	} );
	it( 'should flatten the structure of `raw` field for entities configured with rawAttributes', () => {
		const state = frozenState( {
			entities: {
				config: [
					{
						kind: 'someKind',
						name: 'someName',
						rawAttributes: [ 'title' ],
					},
				],
				records: { ...data },
			},
		} );
		expect(
			getRawEntityRecord( state, 'someKind', 'someName', 'post' )
		).toEqual( {
			title: {
				html: '<h1>post</h1>',
			},
		} );
	} );
	it( 'should allow `null` as raw value', () => {
		const state = frozenState( {
			entities: {
				config: [
					{
						kind: 'someKind',
						name: 'someName',
						rawAttributes: [ 'title' ],
					},
				],
				records: {
					someKind: {
						someName: {
							queriedData: {
								items: {
									default: {
										post: {
											title: {
												raw: null,
												rendered: 'Placeholder',
											},
										},
									},
								},
								itemIsComplete: {
									default: {
										post: true,
									},
								},
								queries: {},
							},
						},
					},
				},
			},
		} );
		expect(
			getRawEntityRecord( state, 'someKind', 'someName', 'post' )
		).toEqual( {
			title: null,
		} );
	} );
} );

describe( 'getEntityRecords', () => {
	it( 'should return null by default', () => {
		const state = frozenState( {
			entities: {
				records: {
					root: {
						postType: {
							queriedData: {
								items: {},
								itemIsComplete: {},
								queries: {},
							},
						},
					},
				},
			},
		} );
		expect( getEntityRecords( state, 'root', 'postType' ) ).toBe( null );
	} );

	it( 'should return null for an unknown entity configuration', () => {
		const state = frozenState( {
			entities: {
				records: {},
			},
		} );

		expect( getEntityRecords( state, 'root', 'postType' ) ).toBe( null );
	} );

	it( 'should return all the records', () => {
		const state = frozenState( {
			entities: {
				records: {
					root: {
						postType: {
							queriedData: {
								items: {
									default: {
										post: { slug: 'post' },
										page: { slug: 'page' },
									},
								},
								itemIsComplete: {
									default: {
										post: true,
										page: true,
									},
								},
								queries: {
									default: {
										'': { itemIds: [ 'post', 'page' ] },
									},
								},
							},
						},
					},
				},
			},
		} );
		expect( getEntityRecords( state, 'root', 'postType' ) ).toEqual( [
			{ slug: 'post' },
			{ slug: 'page' },
		] );
	} );

	it( 'should return filtered items', () => {
		const state = frozenState( {
			entities: {
				records: {
					postType: {
						post: {
							queriedData: {
								items: {
									default: {
										1: {
											id: 1,
											content: 'chicken',
											author: 'bob',
										},
									},
								},
								itemIsComplete: {
									default: {
										1: true,
									},
								},
								queries: {
									default: {
										'_fields=id%2Ccontent': {
											itemIds: [ 1 ],
										},
									},
								},
							},
						},
					},
				},
			},
		} );
		expect(
			getEntityRecords( state, 'postType', 'post', {
				_fields: [ 'id', 'content' ],
			} )
		).toEqual( [ { id: 1, content: 'chicken' } ] );
	} );

	it( 'should return the same instance with the same arguments', () => {
		let state = frozenState( {
			entities: {
				records: {},
			},
		} );

		const postTypeFirstRecords = getEntityRecords(
			state,
			'root',
			'postType'
		);
		const wpBlockFirstRecords = getEntityRecords(
			state,
			'postType',
			'wp_block'
		);

		// Simulate update states.
		state = { ...state };

		const postTypeSecondRecords = getEntityRecords(
			state,
			'root',
			'postType'
		);
		const wpBlockSecondRecords = getEntityRecords(
			state,
			'postType',
			'wp_block'
		);

		expect( postTypeFirstRecords ).toBe( postTypeSecondRecords );
		expect( wpBlockFirstRecords ).toBe( wpBlockSecondRecords );
	} );
} );

describe( '__experimentalGetDirtyEntityRecords', () => {
	it( 'returns a map of objects with each raw edited entity record and its corresponding edits', () => {
		const state = frozenState( {
			entities: {
				config: [
					{
						kind: 'someKind',
						name: 'someName',
						transientEdits: { someTransientEditProperty: true },
					},
				],
				records: {
					someKind: {
						someName: {
							queriedData: {
								items: {
									default: {
										someKey: {
											someProperty: 'somePersistedValue',
											someRawProperty: {
												raw: 'somePersistedRawValue',
											},
											id: 'someKey',
										},
									},
								},
								itemIsComplete: {
									default: {
										someKey: true,
									},
								},
							},
							edits: {
								someKey: {
									someProperty: 'someEditedValue',
									someRawProperty: 'someEditedRawValue',
									someTransientEditProperty:
										'someEditedTransientEditValue',
								},
							},
						},
					},
				},
			},
		} );
		expect( __experimentalGetDirtyEntityRecords( state ) ).toEqual( [
			{ kind: 'someKind', name: 'someName', key: 'someKey', title: '' },
		] );
	} );

	it( 'excludes entity records that no longer exist', () => {
		const state = frozenState( {
			entities: {
				config: [
					{
						kind: 'someKind',
						name: 'someName',
						transientEdits: { someTransientEditProperty: true },
					},
				],
				records: {
					someKind: {
						someName: {
							queriedData: {
								items: {
									default: {
										someKey: {
											someProperty: 'somePersistedValue',
											someRawProperty: {
												raw: 'somePersistedRawValue',
											},
											id: 'someKey',
										},
									},
								},
								itemIsComplete: {
									default: {
										someKey: true,
									},
								},
							},
							edits: {
								someKey: {
									someProperty: 'someEditedValue',
									someRawProperty: 'someEditedRawValue',
									someTransientEditProperty:
										'someEditedTransientEditValue',
								},
								deletedKey: {
									someProperty: 'someEditedValue',
									someRawProperty: 'someEditedRawValue',
									someTransientEditProperty:
										'someEditedTransientEditValue',
								},
							},
						},
					},
				},
			},
		} );
		expect( __experimentalGetDirtyEntityRecords( state ) ).toEqual( [
			{ kind: 'someKind', name: 'someName', key: 'someKey', title: '' },
		] );
	} );
} );

describe( '__experimentalGetEntitiesBeingSaved', () => {
	it( "should return a map of objects with each raw entity record that's being saved", () => {
		const state = frozenState( {
			entities: {
				config: [
					{
						kind: 'someKind',
						name: 'someName',
						transientEdits: { someTransientEditProperty: true },
					},
				],
				records: {
					someKind: {
						someName: {
							queriedData: {
								items: {
									default: {
										someKey: {
											someProperty: 'somePersistedValue',
											someRawProperty: {
												raw: 'somePersistedRawValue',
											},
											id: 'someKey',
										},
									},
								},
								itemIsComplete: {
									default: {
										someKey: true,
									},
								},
							},
							saving: {
								someKey: {
									pending: true,
								},
							},
						},
					},
				},
			},
		} );
		expect( __experimentalGetEntitiesBeingSaved( state ) ).toEqual( [
			{ kind: 'someKind', name: 'someName', key: 'someKey', title: '' },
		] );
	} );
} );

describe( 'getEntityRecordNonTransientEdits', () => {
	it( 'should return an empty object when the entity does not have a loaded config.', () => {
		const state = frozenState( {
			entities: { config: [], records: {} },
		} );
		expect(
			getEntityRecordNonTransientEdits(
				state,
				'someKind',
				'someName',
				'someId'
			)
		).toEqual( {} );
	} );
} );

describe( 'getEmbedPreview()', () => {
	it( 'returns preview stored for url', () => {
		let state = frozenState( {
			embedPreviews: {},
		} );
		expect( getEmbedPreview( state, 'http://example.com/' ) ).toBe(
			undefined
		);

		state = frozenState( {
			embedPreviews: {
				// Any preview is returned as is, whatever its shape.
				'http://example.com/': { records: 42 } as unknown as {
					html: string;
				},
			},
		} );
		expect( getEmbedPreview( state, 'http://example.com/' ) ).toEqual( {
			records: 42,
		} );
	} );
} );

describe( 'isPreviewEmbedFallback()', () => {
	it( 'returns true if the preview html is just a single link', () => {
		const state = frozenState( {
			embedPreviews: {
				'http://example.com/': {
					html: '<a href="http://example.com/">http://example.com/</a>',
				},
			},
		} );
		expect(
			isPreviewEmbedFallback( state, 'http://example.com/' )
		).toEqual( true );
	} );
} );

describe( 'canUser', () => {
	it( 'returns undefined by default', () => {
		const state = frozenState( {
			userPermissions: {},
		} );
		expect( canUser( state, 'create', 'media' ) ).toBe( undefined );
		expect(
			canUser( state, 'create', { kind: 'postType', name: 'attachment' } )
		).toBe( undefined );
	} );

	it( 'returns null when entity kind or name is missing', () => {
		const state = frozenState( {
			userPermissions: {},
		} );
		expect(
			canUser(
				state,
				'create',
				// @ts-expect-error Tests the guard against a resource without a kind.
				{ name: 'attachment' }
			)
		).toBe( false );
		expect(
			canUser(
				state,
				'create',
				// @ts-expect-error Tests the guard against a resource without a name.
				{ kind: 'postType' }
			)
		).toBe( false );
	} );

	it( 'returns whether an action can be performed', () => {
		const state = frozenState( {
			userPermissions: {
				'create/media': false,
				'create/postType/attachment': false,
			},
		} );
		expect( canUser( state, 'create', 'media' ) ).toBe( false );
		expect(
			canUser( state, 'create', { kind: 'postType', name: 'attachment' } )
		).toBe( false );
	} );

	it( 'returns whether an action can be performed for a given resource', () => {
		const state = frozenState( {
			userPermissions: {
				'create/media/123': false,
				'create/postType/attachment/123': false,
			},
		} );
		expect( canUser( state, 'create', 'media', 123 ) ).toBe( false );
		expect(
			canUser( state, 'create', {
				kind: 'postType',
				name: 'attachment',
				id: 123,
			} )
		).toBe( false );
	} );
} );

describe( 'getAutosave', () => {
	const testAutosave = {
		author: 1,
		title: { raw: '' },
		excerpt: { raw: '' },
		content: { raw: '' },
	};

	it( 'returns undefined if no autosaves exist for the post id in state', () => {
		const postType = 'post';
		const postId = 2;
		const author = 2;
		const state = partialState( {
			autosaves: {
				1: [ testAutosave ],
				2: [ testAutosave ],
			},
		} );

		const result = getAutosave( state, postType, postId, author );

		expect( result ).toBeUndefined();
	} );

	it( 'returns undefined if an authorId is not provided (or undefined)', () => {
		const postType = 'post';
		const postId = 1;
		const state = partialState( {
			autosaves: {
				1: [ testAutosave ],
			},
		} );

		// @ts-expect-error Tests the guard against a missing author ID.
		const result = getAutosave( state, postType, postId );

		expect( result ).toBeUndefined();
	} );

	it( 'returns undefined if there are autosaves for the post id, but none matching the autosave for the author', () => {
		const postType = 'post';
		const postId = 1;
		const author = 2;
		const state = partialState( {
			autosaves: {
				[ postId ]: [ testAutosave ],
				2: [ testAutosave ],
			},
		} );

		const result = getAutosave( state, postType, postId, author );

		expect( result ).toBeUndefined();
	} );

	it( 'returns the autosave for the post id and author when it exists in state', () => {
		const postType = 'post';
		const postId = 1;
		const author = 2;
		const expectedAutosave = {
			author,
			title: { raw: '' },
			excerpt: { raw: '' },
			content: { raw: '' },
		};
		const state = partialState( {
			autosaves: {
				[ postId ]: [ testAutosave, expectedAutosave ],
				2: [ testAutosave ],
			},
		} );

		const result = getAutosave( state, postType, postId, author );

		expect( result ).toEqual( expectedAutosave );
	} );
} );

describe( 'getAutosaves', () => {
	it( 'returns undefined for the provided post id if no autosaves exist for it in state', () => {
		const postType = 'post';
		const postId = 2;
		const autosaves = [
			{ title: { raw: '' }, excerpt: { raw: '' }, content: { raw: '' } },
		];
		const state = partialState( {
			autosaves: {
				1: autosaves,
			},
		} );

		const result = getAutosaves( state, postType, postId );

		expect( result ).toBeUndefined();
	} );

	it( 'returns the autosaves for the provided post id when they exist in state', () => {
		const postType = 'post';
		const postId = 1;
		const autosaves = [
			{ title: { raw: '' }, excerpt: { raw: '' }, content: { raw: '' } },
		];
		const state = partialState( {
			autosaves: {
				1: autosaves,
			},
		} );

		const result = getAutosaves( state, postType, postId );

		expect( result ).toEqual( autosaves );
	} );
} );

describe( 'getCurrentUser', () => {
	it( 'returns undefined if no user exists in state', () => {
		const state = partialState( {} );

		expect( getCurrentUser( state ) ).toBeUndefined();
	} );

	it( 'returns the user object when a user exists in state', () => {
		const currentUser = {
			id: 1,
		};

		const state = partialState( {
			currentUser,
		} );

		expect( getCurrentUser( state ) ).toEqual( currentUser );
	} );
} );

describe( 'getRevisions', () => {
	it( 'should return revisions', () => {
		const state = frozenState( {
			entities: {
				records: {
					postType: {
						post: {
							revisions: {
								1: {
									items: {
										default: {
											10: {
												id: 10,
												content: 'chicken',
												author: 'bob',
												parent: 1,
											},
										},
									},
									itemIsComplete: {
										default: {
											10: true,
										},
									},
									queries: {
										default: {
											'': { itemIds: [ 10 ] },
										},
									},
								},
							},
						},
					},
				},
			},
		} );

		expect( getRevisions( state, 'postType', 'post', 1 ) ).toEqual( [
			{
				id: 10,
				content: 'chicken',
				author: 'bob',
				parent: 1,
			},
		] );
	} );
} );

describe( 'getRevision', () => {
	it( 'should return a specific revision', () => {
		const state = frozenState( {
			entities: {
				records: {
					postType: {
						post: {
							revisions: {
								1: {
									items: {
										default: {
											10: {
												id: 10,
												content: 'chicken',
												author: 'bob',
												parent: 1,
											},
										},
									},
									itemIsComplete: {
										default: {
											10: true,
										},
									},
									queries: {
										default: {
											'': [ 10 ],
										},
									},
								},
							},
						},
					},
				},
			},
		} );

		expect( getRevision( state, 'postType', 'post', 1, 10 ) ).toEqual( {
			id: 10,
			content: 'chicken',
			author: 'bob',
			parent: 1,
		} );
	} );

	it( 'should return the same filtered revision for equivalent queries', () => {
		const state = frozenState( {
			entities: {
				records: {
					postType: {
						post: {
							revisions: {
								1: {
									items: {
										edit: {
											10: {
												id: 10,
												title: { raw: 'chicken' },
												parent: 1,
											},
										},
									},
									itemIsComplete: { edit: { 10: true } },
									queries: {},
								},
							},
						},
					},
				},
			},
		} );

		const first = getRevision( state, 'postType', 'post', 1, 10, {
			context: 'edit',
			_fields: 'id,title.raw',
		} );
		const second = getRevision( state, 'postType', 'post', 1, 10, {
			context: 'edit',
			_fields: 'id,title.raw',
		} );

		expect( second ).toBe( first );
		expect( first ).toEqual( { id: 10, title: { raw: 'chicken' } } );
	} );
} );

describe( 'hasRevision', () => {
	it( 'returns false if revision has not been received', () => {
		const state = frozenState( {
			entities: {
				records: {
					postType: {
						post: {
							revisions: {
								1: {
									items: {},
									itemIsComplete: {},
									queries: {},
								},
							},
						},
					},
				},
			},
		} );
		expect( hasRevision( state, 'postType', 'post', 1, 10 ) ).toBe( false );
	} );

	it( 'returns false if parent record does not exist', () => {
		const state = frozenState( {
			entities: {
				records: {},
			},
		} );
		expect( hasRevision( state, 'postType', 'post', 1, 10 ) ).toBe( false );
	} );

	it( 'returns true when full revision exists and no fields query', () => {
		const state = frozenState( {
			entities: {
				records: {
					postType: {
						post: {
							revisions: {
								1: {
									items: {
										default: {
											10: {
												id: 10,
												content: 'chicken',
												parent: 1,
											},
										},
									},
									itemIsComplete: {
										default: {
											10: true,
										},
									},
									queries: {},
								},
							},
						},
					},
				},
			},
		} );
		expect( hasRevision( state, 'postType', 'post', 1, 10 ) ).toBe( true );
	} );

	it( 'returns true when requested fields exist on the revision', () => {
		const state = frozenState( {
			entities: {
				records: {
					postType: {
						post: {
							revisions: {
								1: {
									items: {
										default: {
											10: {
												id: 10,
												content: 'chicken',
												title: { raw: 'egg' },
												parent: 1,
											},
										},
									},
									itemIsComplete: {
										default: {
											10: true,
										},
									},
									queries: {},
								},
							},
						},
					},
				},
			},
		} );
		expect(
			hasRevision( state, 'postType', 'post', 1, 10, {
				_fields: [ 'id', 'content' ],
			} )
		).toBe( true );
		expect(
			hasRevision( state, 'postType', 'post', 1, 10, {
				_fields: [ 'id', 'title.raw' ],
			} )
		).toBe( true );
	} );

	it( 'returns false when requested fields are missing', () => {
		const state = frozenState( {
			entities: {
				records: {
					postType: {
						post: {
							revisions: {
								1: {
									items: {
										default: {
											10: {
												id: 10,
												parent: 1,
											},
										},
									},
									itemIsComplete: {
										default: {
											10: true,
										},
									},
									queries: {},
								},
							},
						},
					},
				},
			},
		} );
		expect(
			hasRevision( state, 'postType', 'post', 1, 10, {
				_fields: [ 'id', 'content' ],
			} )
		).toBe( false );
		expect(
			hasRevision( state, 'postType', 'post', 1, 10, {
				_fields: [ 'id', 'title.raw' ],
			} )
		).toBe( false );
	} );
} );

describe( 'getViewConfig', () => {
	it( 'returns the config received for the entity', () => {
		const config = { default_view: { type: 'table' } };
		const state = frozenState( {
			viewConfigs: { 'postType/page': config },
		} );

		expect( getViewConfig( state, 'postType', 'page' ) ).toEqual( config );
	} );

	it( 'returns the same object with undefined properties until loaded', () => {
		const state = frozenState( { viewConfigs: {} } );
		const config = getViewConfig( state, 'postType', 'page' );

		expect( config ).toStrictEqual( {
			default_view: undefined,
			default_layouts: undefined,
			view_list: undefined,
			form: undefined,
		} );
		expect( getViewConfig( state, 'postType', 'page' ) ).toBe( config );
	} );
} );

describe( 'getEntityFieldsConfig', () => {
	it( 'returns undefined until the fields of the entity are received', () => {
		const state = frozenState( { fieldsConfigs: {} } );

		expect(
			getEntityFieldsConfig( state, 'postType', 'page' )
		).toBeUndefined();
	} );

	it( 'returns the received fields of the entity', () => {
		const config = { kind: 'postType', name: 'page', fields: [] };
		const state = frozenState( {
			fieldsConfigs: { postType: { page: config } },
		} );

		expect( getEntityFieldsConfig( state, 'postType', 'page' ) ).toBe(
			config
		);
		expect(
			getEntityFieldsConfig( state, 'postType', 'post' )
		).toBeUndefined();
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
