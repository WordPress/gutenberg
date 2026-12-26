import {
	afterEach,
	beforeEach,
	describe,
	expect,
	test,
	vi,
	type Mock,
} from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { Y, CRDT_RECORD_MAP_KEY } from '@wordpress/sync';
import { PostEditorAwareness } from '../../awareness/post-editor-awareness';
import {
	useActiveCollaborators,
	useResolvedSelection,
	useGetDebugData,
	useIsDisconnected,
	useOnCollaboratorJoin,
	useOnCollaboratorLeave,
	useOnPostSave,
} from '../use-post-editor-awareness-state';
import { getEntitySyncManager, type EntityAwareness } from '../../entity-sync';
import { SelectionType } from '../../utils/crdt-user-selections';
import type {
	PostEditorAwarenessState,
	PostSaveEvent,
	YDocDebugData,
} from '../../awareness/types';
import type { SelectionCursor } from '../../types';

// Mock the entity sync manager
vi.mock( import( '../../entity-sync' ), () => ( {
	getEntitySyncManager: vi.fn(),
} ) );

const mockPostContentBlocks = [
	{ clientId: 'block-1', name: 'core/paragraph', innerBlocks: [] },
];

vi.mock( import( '../../awareness/block-lookup' ), () => ( {
	usePostContentBlocks: vi.fn( () => mockPostContentBlocks ),
} ) );

const mockAvatarUrls = {
	'24': 'https://example.com/avatar-24.png',
	'48': 'https://example.com/avatar-48.png',
	'96': 'https://example.com/avatar-96.png',
};

const createMockActiveUser = (
	overrides: Partial< PostEditorAwarenessState > = {}
): PostEditorAwarenessState => ( {
	clientId: 12345,
	isMe: false,
	isConnected: true,
	collaboratorInfo: {
		id: 1,
		name: 'Test User',
		slug: 'test-user',
		avatar_urls: mockAvatarUrls,
		browserType: 'Chrome',
		enteredAt: 1704067200000,
	},
	editorState: {
		selection: {
			type: SelectionType.None,
		},
	},
	...overrides,
} );

const createMockDebugData = (): YDocDebugData => ( {
	doc: { testKey: 'testValue' },
	clients: {},
	collaboratorMap: {},
} );

describe( 'use-post-editor-awareness-state hooks', () => {
	let mockAwareness: Required< { [ K in keyof EntityAwareness ]: Mock } >;
	let mockServices: {
		getAwareness: Mock;
	};
	let stateChangeCallback:
		( ( newState: PostEditorAwarenessState[] ) => void ) | null;
	let onSave: ( event: PostSaveEvent ) => void;

	beforeEach( () => {
		stateChangeCallback = null;
		mockAwareness = {
			getCurrentState: vi.fn().mockReturnValue( [] ),
			onStateChange: vi.fn( ( callback ) => {
				stateChangeCallback = callback;
				return vi.fn(); // unsubscribe function
			} ),
			resolveSelection: vi.fn().mockReturnValue( null ),
			getDebugData: vi.fn().mockReturnValue( createMockDebugData() ),
			onPostSave: vi.fn( ( listener ) => {
				onSave = listener;
				return vi.fn();
			} ),
		};

		mockServices = {
			getAwareness: vi.fn().mockReturnValue( mockAwareness ),
		};

		( getEntitySyncManager as Mock ).mockReturnValue( {
			services: mockServices,
		} );
	} );

	afterEach( () => {
		vi.clearAllMocks();
	} );

	describe( 'useActiveUsers', () => {
		test( 'should return empty array when postId is null', () => {
			const { result } = renderHook( () =>
				useActiveCollaborators( null, 'post' )
			);

			expect( result.current ).toEqual( [] );
			expect( mockServices.getAwareness ).not.toHaveBeenCalled();
		} );

		test( 'should return empty array when postType is null', () => {
			const { result } = renderHook( () =>
				useActiveCollaborators( 123, null )
			);

			expect( result.current ).toEqual( [] );
			expect( mockServices.getAwareness ).not.toHaveBeenCalled();
		} );

		test( 'should return empty array when getEntitySyncManager returns undefined', () => {
			( getEntitySyncManager as Mock ).mockReturnValue( undefined );

			const { result } = renderHook( () =>
				useActiveCollaborators( 123, 'post' )
			);

			expect( result.current ).toEqual( [] );
		} );

		test( 'should return empty array when awareness is not available', () => {
			mockServices.getAwareness.mockReturnValue( undefined );

			const { result } = renderHook( () =>
				useActiveCollaborators( 123, 'post' )
			);

			expect( result.current ).toEqual( [] );
		} );

		test( 'should call getAwareness with correct parameters', () => {
			renderHook( () => useActiveCollaborators( 123, 'post' ) );

			expect( mockServices.getAwareness ).toHaveBeenCalledWith(
				'postType/post',
				'123'
			);
		} );

		test( 'shows collaborators when the provider only supports presence', () => {
			const users = [ createMockActiveUser() ];
			mockServices.getAwareness.mockReturnValue( {
				getCurrentState: () => users,
				onStateChange: mockAwareness.onStateChange,
			} );
			const { result } = renderHook( () => {
				useOnPostSave( 123, 'post', vi.fn() );
				return useActiveCollaborators( 123, 'post' );
			} );

			expect( result.current ).toEqual( users );
		} );

		test( 'should return initial state from getCurrentState', () => {
			const mockUsers = [ createMockActiveUser() ];
			mockAwareness.getCurrentState.mockReturnValue( mockUsers );

			const { result } = renderHook( () =>
				useActiveCollaborators( 123, 'post' )
			);

			expect( result.current ).toEqual( mockUsers );
		} );

		test( 'does not expose a collaborator until identity information is available', () => {
			const incompleteCollaborator = {
				...createMockActiveUser(),
				collaboratorInfo: undefined,
			} as unknown as PostEditorAwarenessState;
			mockAwareness.getCurrentState.mockReturnValue( [
				incompleteCollaborator,
			] );

			const { result } = renderHook( () =>
				useActiveCollaborators( 123, 'post' )
			);

			expect( result.current ).toEqual( [] );
		} );

		test( 'should subscribe to state changes', () => {
			renderHook( () => useActiveCollaborators( 123, 'post' ) );

			expect( mockAwareness.onStateChange ).toHaveBeenCalled();
		} );

		test( 'should update state when awareness emits changes', async () => {
			const initialUsers: PostEditorAwarenessState[] = [];
			const updatedUsers = [ createMockActiveUser() ];

			mockAwareness.getCurrentState.mockReturnValue( initialUsers );

			const { result } = renderHook( () =>
				useActiveCollaborators( 123, 'post' )
			);

			expect( result.current ).toEqual( initialUsers );

			// Simulate awareness state change
			act( () => {
				stateChangeCallback?.( updatedUsers );
			} );

			await waitFor( () => {
				expect( result.current ).toEqual( updatedUsers );
			} );
		} );

		test( 'should unsubscribe when postId changes', () => {
			const unsubscribe = vi.fn();
			mockAwareness.onStateChange.mockReturnValue( unsubscribe );

			const { rerender } = renderHook(
				( { postId } ) => useActiveCollaborators( postId, 'post' ),
				{ initialProps: { postId: 123 as number | null } }
			);

			expect( unsubscribe ).not.toHaveBeenCalled();

			rerender( { postId: 456 } );

			expect( unsubscribe ).toHaveBeenCalled();
		} );

		test( 'should unsubscribe when postType changes', () => {
			const unsubscribe = vi.fn();
			mockAwareness.onStateChange.mockReturnValue( unsubscribe );

			const { rerender } = renderHook(
				( { postType } ) => useActiveCollaborators( 123, postType ),
				{ initialProps: { postType: 'post' as string | null } }
			);

			expect( unsubscribe ).not.toHaveBeenCalled();

			rerender( { postType: 'page' } );

			expect( unsubscribe ).toHaveBeenCalled();
		} );

		test( 'should reset state when postId becomes null', () => {
			const mockUsers = [ createMockActiveUser() ];
			mockAwareness.getCurrentState.mockReturnValue( mockUsers );

			const { result, rerender } = renderHook(
				( { postId } ) => useActiveCollaborators( postId, 'post' ),
				{ initialProps: { postId: 123 as number | null } }
			);

			expect( result.current ).toEqual( mockUsers );

			rerender( { postId: null } );

			expect( result.current ).toEqual( [] );
		} );
	} );

	describe( 'useResolvedSelection', () => {
		test( 'should return function that returns default when postId is null', () => {
			const { result } = renderHook( () =>
				useResolvedSelection( null, 'post' )
			);

			const mockSelection: SelectionCursor = {
				type: SelectionType.Cursor,
				cursorPosition: {
					relativePosition: {} as any,
					absoluteOffset: 5,
				},
			};

			expect( result.current( mockSelection ) ).toEqual( {
				richTextOffset: null,
				localClientId: null,
				attributeKey: null,
			} );
		} );

		test( 'should call awareness.resolveSelection with selection and blocks', () => {
			const mockSelection: SelectionCursor< { offset: number } > = {
				type: SelectionType.Cursor,
				cursorPosition: { offset: 5 },
			};
			mockAwareness.resolveSelection.mockReturnValue( {
				richTextOffset: 10,
				localClientId: 'block-1',
				attributeKey: 'content',
			} );

			const { result } = renderHook( () =>
				useResolvedSelection( 123, 'post' )
			);

			const position = result.current( mockSelection );

			expect( mockAwareness.resolveSelection ).toHaveBeenCalledWith(
				mockSelection,
				mockPostContentBlocks
			);
			expect( position ).toEqual( {
				richTextOffset: 10,
				localClientId: 'block-1',
				attributeKey: 'content',
			} );
		} );
	} );

	describe( 'useGetDebugData', () => {
		test( 'should return default debug data when postId is null', () => {
			const { result } = renderHook( () =>
				useGetDebugData( null, 'post' )
			);

			expect( result.current ).toEqual( {
				doc: {},
				clients: {},
				collaboratorMap: {},
			} );
		} );

		test( 'returns default debug data when the provider omits diagnostics', () => {
			mockServices.getAwareness.mockReturnValue( {
				getCurrentState: () => [],
				onStateChange: mockAwareness.onStateChange,
			} );
			const { result } = renderHook( () =>
				useGetDebugData( 123, 'post' )
			);
			expect( result.current ).toEqual( {
				doc: {},
				clients: {},
				collaboratorMap: {},
			} );
		} );

		test( 'should call awareness.getDebugData and return result', () => {
			const mockDebugData = createMockDebugData();
			mockAwareness.getDebugData.mockReturnValue( mockDebugData );

			const { result } = renderHook( () =>
				useGetDebugData( 123, 'post' )
			);

			expect( result.current ).toEqual( mockDebugData );
		} );
	} );

	describe( 'useIsDisconnected', () => {
		test( 'should return false when postId is null', () => {
			const { result } = renderHook( () =>
				useIsDisconnected( null, 'post' )
			);

			expect( result.current ).toBe( false );
		} );

		test( 'should return false when current user is connected', () => {
			const connectedUser = createMockActiveUser( {
				isMe: true,
				isConnected: true,
			} );
			mockAwareness.getCurrentState.mockReturnValue( [ connectedUser ] );

			const { result } = renderHook( () =>
				useIsDisconnected( 123, 'post' )
			);

			expect( result.current ).toBe( false );
		} );

		test( 'should return true when current user is disconnected', () => {
			const disconnectedUser = createMockActiveUser( {
				isMe: true,
				isConnected: false,
			} );
			mockAwareness.getCurrentState.mockReturnValue( [
				disconnectedUser,
			] );

			const { result } = renderHook( () =>
				useIsDisconnected( 123, 'post' )
			);

			expect( result.current ).toBe( true );
		} );

		test( 'should return false when no user is marked as me', () => {
			const otherUser = createMockActiveUser( {
				isMe: false,
				isConnected: false,
			} );
			mockAwareness.getCurrentState.mockReturnValue( [ otherUser ] );

			const { result } = renderHook( () =>
				useIsDisconnected( 123, 'post' )
			);

			expect( result.current ).toBe( false );
		} );

		test( 'should update when state changes to disconnected', async () => {
			const connectedUser = createMockActiveUser( {
				isMe: true,
				isConnected: true,
			} );
			const disconnectedUser = createMockActiveUser( {
				isMe: true,
				isConnected: false,
			} );

			mockAwareness.getCurrentState.mockReturnValue( [ connectedUser ] );

			const { result } = renderHook( () =>
				useIsDisconnected( 123, 'post' )
			);

			expect( result.current ).toBe( false );

			// Simulate disconnection
			act( () => {
				stateChangeCallback?.( [ disconnectedUser ] );
			} );

			await waitFor( () => {
				expect( result.current ).toBe( true );
			} );
		} );
	} );

	describe( 'hook cleanup', () => {
		test( 'should unsubscribe on unmount', () => {
			const unsubscribe = vi.fn();
			mockAwareness.onStateChange.mockReturnValue( unsubscribe );

			const { unmount } = renderHook( () =>
				useActiveCollaborators( 123, 'post' )
			);

			expect( unsubscribe ).not.toHaveBeenCalled();

			unmount();

			expect( unsubscribe ).toHaveBeenCalled();
		} );
	} );

	describe( 'multiple users scenario', () => {
		test( 'should handle resolved and fallback active users together', () => {
			const user1 = createMockActiveUser( {
				clientId: 1,
				isMe: true,
				collaboratorInfo: {
					id: 1,
					name: 'User One',
					slug: 'user-one',
					avatar_urls: mockAvatarUrls,
					browserType: 'Chrome',
					enteredAt: 1704067200000,
				},
			} );
			const user2 = createMockActiveUser( {
				clientId: 2,
				isMe: false,
				collaboratorInfo: {
					id: null,
					name: 'Anonymous User',
					slug: 'anonymous-2',
					browserType: 'Firefox',
					enteredAt: 1704067300000,
				},
			} );

			mockAwareness.getCurrentState.mockReturnValue( [ user1, user2 ] );

			const { result } = renderHook( () =>
				useActiveCollaborators( 123, 'post' )
			);

			expect( result.current ).toHaveLength( 2 );
			expect( result.current[ 0 ].collaboratorInfo.name ).toBe(
				'User One'
			);
			expect( result.current[ 1 ].collaboratorInfo.name ).toBe(
				'Anonymous User'
			);
		} );

		test( 'should identify correct user as disconnected among multiple', () => {
			const meConnected = createMockActiveUser( {
				clientId: 1,
				isMe: true,
				isConnected: true,
			} );
			const otherDisconnected = createMockActiveUser( {
				clientId: 2,
				isMe: false,
				isConnected: false,
			} );

			mockAwareness.getCurrentState.mockReturnValue( [
				meConnected,
				otherDisconnected,
			] );

			const { result } = renderHook( () =>
				useIsDisconnected( 123, 'post' )
			);

			// Should be false because *I* am connected (other user's status doesn't matter)
			expect( result.current ).toBe( false );
		} );
	} );

	describe( 'useOnCollaboratorJoin', () => {
		const me = createMockActiveUser( {
			clientId: 1,
			isMe: true,
			collaboratorInfo: {
				id: 1,
				name: 'Me',
				slug: 'me',
				avatar_urls: mockAvatarUrls,
				browserType: 'Chrome',
				enteredAt: 1704067200000,
			},
		} );

		const alice = createMockActiveUser( {
			clientId: 2,
			isMe: false,
			collaboratorInfo: {
				id: 100,
				name: 'Alice',
				slug: 'alice',
				avatar_urls: mockAvatarUrls,
				browserType: 'Chrome',
				enteredAt: 1704067300000,
			},
		} );

		test( 'should not fire on initial mount', () => {
			const callback = vi.fn();
			mockAwareness.getCurrentState.mockReturnValue( [ me, alice ] );

			renderHook( () => useOnCollaboratorJoin( 123, 'post', callback ) );

			expect( callback ).not.toHaveBeenCalled();
		} );

		test( 'should not fire when collaborators load after initially empty state', async () => {
			const callback = vi.fn();
			mockAwareness.getCurrentState.mockReturnValue( [] );

			renderHook( () => useOnCollaboratorJoin( 123, 'post', callback ) );

			// Simulate store hydration: collaborators appear
			act( () => {
				stateChangeCallback?.( [ me, alice ] );
			} );

			await waitFor( () => {
				expect( callback ).not.toHaveBeenCalled();
			} );
		} );

		test( 'should fire callback when a new collaborator joins', async () => {
			const callback = vi.fn();
			mockAwareness.getCurrentState.mockReturnValue( [ me ] );

			renderHook( () => useOnCollaboratorJoin( 123, 'post', callback ) );

			// Alice joins
			act( () => {
				stateChangeCallback?.( [ me, alice ] );
			} );

			await waitFor( () => {
				expect( callback ).toHaveBeenCalledWith( alice, me );
			} );
		} );

		test( 'should not fire callback for the current user', async () => {
			const callback = vi.fn();
			mockAwareness.getCurrentState.mockReturnValue( [] );

			renderHook( () => useOnCollaboratorJoin( 123, 'post', callback ) );

			// First: hydrate with alice so prevCollaborators is non-empty
			act( () => {
				stateChangeCallback?.( [ alice ] );
			} );

			// Now "me" appears
			act( () => {
				stateChangeCallback?.( [ alice, me ] );
			} );

			await waitFor( () => {
				expect( callback ).not.toHaveBeenCalled();
			} );
		} );

		test( 'should not fire when postId is null', () => {
			const callback = vi.fn();

			renderHook( () => useOnCollaboratorJoin( null, 'post', callback ) );

			expect( callback ).not.toHaveBeenCalled();
			expect( mockServices.getAwareness ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'useOnCollaboratorLeave', () => {
		const me = createMockActiveUser( {
			clientId: 1,
			isMe: true,
		} );

		const alice = createMockActiveUser( {
			clientId: 2,
			isMe: false,
			isConnected: true,
			collaboratorInfo: {
				id: 100,
				name: 'Alice',
				slug: 'alice',
				avatar_urls: mockAvatarUrls,
				browserType: 'Chrome',
				enteredAt: 1704067300000,
			},
		} );

		test( 'should fire callback when a connected collaborator disconnects', async () => {
			const callback = vi.fn();
			mockAwareness.getCurrentState.mockReturnValue( [ me, alice ] );

			renderHook( () => useOnCollaboratorLeave( 123, 'post', callback ) );

			// Alice disconnects
			act( () => {
				stateChangeCallback?.( [
					me,
					{ ...alice, isConnected: false },
				] );
			} );

			await waitFor( () => {
				expect( callback ).toHaveBeenCalledWith( alice );
			} );
		} );

		test( 'should fire callback when a connected collaborator disappears from the list', async () => {
			const callback = vi.fn();
			mockAwareness.getCurrentState.mockReturnValue( [ me, alice ] );

			renderHook( () => useOnCollaboratorLeave( 123, 'post', callback ) );

			// Alice disappears entirely
			act( () => {
				stateChangeCallback?.( [ me ] );
			} );

			await waitFor( () => {
				expect( callback ).toHaveBeenCalledWith( alice );
			} );
		} );

		test( 'should not fire callback when an already-disconnected collaborator is removed', async () => {
			const callback = vi.fn();
			const disconnectedAlice = { ...alice, isConnected: false };
			mockAwareness.getCurrentState.mockReturnValue( [
				me,
				disconnectedAlice,
			] );

			renderHook( () => useOnCollaboratorLeave( 123, 'post', callback ) );

			// Disconnected Alice is removed from list (cleanup after delay)
			act( () => {
				stateChangeCallback?.( [ me ] );
			} );

			await waitFor( () => {
				expect( callback ).not.toHaveBeenCalled();
			} );
		} );

		test( 'should not fire callback for the current user disconnecting', async () => {
			const callback = vi.fn();
			mockAwareness.getCurrentState.mockReturnValue( [ me, alice ] );

			renderHook( () => useOnCollaboratorLeave( 123, 'post', callback ) );

			// "Me" disconnects
			act( () => {
				stateChangeCallback?.( [
					{ ...me, isConnected: false },
					alice,
				] );
			} );

			await waitFor( () => {
				expect( callback ).not.toHaveBeenCalled();
			} );
		} );

		test( 'should not fire on initial mount', () => {
			const callback = vi.fn();
			mockAwareness.getCurrentState.mockReturnValue( [ me, alice ] );

			renderHook( () => useOnCollaboratorLeave( 123, 'post', callback ) );

			expect( callback ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'useOnPostSave', () => {
		const me = createMockActiveUser( {
			clientId: 1,
			isMe: true,
		} );

		const alice = createMockActiveUser( {
			clientId: 2,
			isMe: false,
			collaboratorInfo: {
				id: 100,
				name: 'Alice',
				slug: 'alice',
				avatar_urls: mockAvatarUrls,
				browserType: 'Chrome',
				enteredAt: 1704067300000,
			},
		} );

		test( 'should fire callback when a remote collaborator saves', async () => {
			const callback = vi.fn();
			mockAwareness.getCurrentState.mockReturnValue( [ me, alice ] );

			const doc = new Y.Doc();
			const awareness = new PostEditorAwareness(
				doc,
				'postType',
				'post',
				123
			);
			mockAwareness.onPostSave.mockImplementation( ( listener ) =>
				awareness.onPostSave( listener )
			);
			const { unmount } = renderHook( () =>
				useOnPostSave( 123, 'post', callback )
			);

			const state = doc.getMap( 'state' );
			const savedAt = Date.now() + 1000;
			act( () => {
				doc.getMap( CRDT_RECORD_MAP_KEY ).set( 'status', 'draft' );
				state.set( 'savedBy', alice.clientId );
				state.set( 'savedAt', savedAt - 2000 );
			} );
			expect( callback ).not.toHaveBeenCalled();

			act( () => {
				state.set( 'savedAt', savedAt );
			} );

			await waitFor( () => {
				expect( callback ).toHaveBeenCalledWith(
					{
						savedAt,
						savedByClientId: alice.clientId,
						postStatus: 'draft',
					},
					alice,
					null
				);
			} );

			const unobserve = vi.spyOn( state, 'unobserve' );
			unmount();
			expect( unobserve ).toHaveBeenCalledOnce();
			doc.destroy();
		} );

		test( 'should pass previous save event on subsequent saves', async () => {
			const callback = vi.fn();
			mockAwareness.getCurrentState.mockReturnValue( [ me, alice ] );

			renderHook( () => useOnPostSave( 123, 'post', callback ) );

			// First save
			const firstSavedAt = Date.now() + 1000;
			act( () => {
				onSave( {
					savedAt: firstSavedAt,
					savedByClientId: alice.clientId,
					postStatus: 'draft',
				} );
			} );

			await waitFor( () => {
				expect( callback ).toHaveBeenCalledTimes( 1 );
			} );

			// Second save
			const secondSavedAt = Date.now() + 2000;
			act( () => {
				onSave( {
					savedAt: secondSavedAt,
					savedByClientId: alice.clientId,
					postStatus: 'publish',
				} );
			} );

			await waitFor( () => {
				expect( callback ).toHaveBeenCalledTimes( 2 );
			} );

			expect( callback ).toHaveBeenLastCalledWith(
				{
					savedAt: secondSavedAt,
					savedByClientId: alice.clientId,
					postStatus: 'publish',
				},
				alice,
				{
					savedAt: firstSavedAt,
					savedByClientId: alice.clientId,
					postStatus: 'draft',
				}
			);
		} );

		test( 'should not fire callback when the current user saves', async () => {
			const callback = vi.fn();
			mockAwareness.getCurrentState.mockReturnValue( [ me, alice ] );

			renderHook( () => useOnPostSave( 123, 'post', callback ) );

			// Simulate a save event by "me"
			const savedAt = Date.now() + 1000;
			act( () => {
				onSave( {
					savedAt,
					savedByClientId: me.clientId,
					postStatus: 'draft',
				} );
			} );

			await waitFor( () => {
				expect( callback ).not.toHaveBeenCalled();
			} );
		} );

		test( 'should not fire callback when saver is not in the collaborator list', async () => {
			const callback = vi.fn();
			mockAwareness.getCurrentState.mockReturnValue( [ me ] );

			renderHook( () => useOnPostSave( 123, 'post', callback ) );

			// Simulate a save from an unknown client
			const savedAt = Date.now() + 1000;
			act( () => {
				onSave( {
					savedAt,
					savedByClientId: 99999,
					postStatus: 'draft',
				} );
			} );

			await waitFor( () => {
				expect( callback ).not.toHaveBeenCalled();
			} );
		} );

		test( 'should not fire duplicate callbacks for the same savedAt timestamp', async () => {
			const callback = vi.fn();
			mockAwareness.getCurrentState.mockReturnValue( [ me, alice ] );

			renderHook( () => useOnPostSave( 123, 'post', callback ) );

			const savedAt = Date.now() + 1000;
			act( () => {
				onSave( {
					savedAt,
					savedByClientId: alice.clientId,
					postStatus: 'draft',
				} );
			} );

			await waitFor( () => {
				expect( callback ).toHaveBeenCalledTimes( 1 );
			} );

			// Same savedAt again (e.g. component re-render)
			act( () => {
				onSave( {
					savedAt,
					savedByClientId: alice.clientId,
					postStatus: 'draft',
				} );
			} );

			// Should still be 1 call
			expect( callback ).toHaveBeenCalledTimes( 1 );
		} );

		test( 'should not fire when postId is null', () => {
			const callback = vi.fn();

			renderHook( () => useOnPostSave( null, 'post', callback ) );

			expect( callback ).not.toHaveBeenCalled();
		} );
	} );
} );
