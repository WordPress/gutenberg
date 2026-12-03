import {
	afterEach,
	beforeEach,
	describe,
	expect,
	test,
	vi,
	type Mock,
} from 'vitest';
import { Y } from '@wordpress/sync';
import { resolveSelect } from '@wordpress/data';
import {
	BaseAwarenessState,
	BaseAwareness,
	baseEqualityFieldChecks,
} from '../base-awareness';
import { areCollaboratorInfosEqual } from '../utils';
import type { BaseState, CollaboratorInfo } from '../types';

// Mock WordPress data
vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	resolveSelect: vi.fn(),
} ) );

// Mock window.navigator.userAgent
const mockUserAgent = ( userAgent: string ) => {
	Object.defineProperty( window.navigator, 'userAgent', {
		value: userAgent,
		configurable: true,
	} );
};

const mockAvatarUrls = {
	'24': 'https://example.com/avatar-24.png',
	'48': 'https://example.com/avatar-48.png',
	'96': 'https://example.com/avatar-96.png',
};

const createMockCollaboratorInfo = () => ( {
	id: 1,
	name: 'Test User',
	slug: 'test-user',
	avatar_urls: mockAvatarUrls,
} );

describe( 'BaseAwareness', () => {
	let doc: Y.Doc;

	beforeEach( () => {
		vi.useFakeTimers();
		doc = new Y.Doc();

		// Reset to Chrome
		mockUserAgent(
			'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
		);

		// Mock Date.now for consistent timestamps
		vi.spyOn( Date, 'now' ).mockReturnValue( 1704067200000 );

		// Mock resolveSelect to return getCurrentUser
		( resolveSelect as Mock ).mockReturnValue( {
			getCurrentUser: vi
				.fn()
				.mockResolvedValue( createMockCollaboratorInfo() ),
		} );
	} );

	afterEach( () => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		doc.destroy();
	} );

	describe( 'construction', () => {
		test( 'should create instance with Y.Doc', () => {
			const awareness = new BaseAwareness( doc );
			expect( awareness ).toBeInstanceOf( BaseAwareness );
		} );

		test( 'should have correct clientID from doc', () => {
			const awareness = new BaseAwareness( doc );
			expect( awareness.clientID ).toBe( doc.clientID );
		} );
	} );

	describe( 'setUp', () => {
		test( 'should be idempotent', () => {
			const awareness = new BaseAwareness( doc );

			awareness.setUp();
			awareness.setUp();
			// Should not throw and should only call getCurrentUser once
			expect( resolveSelect ).toHaveBeenCalledTimes( 1 );
		} );

		test( 'publishes the resolved WordPress identity once', async () => {
			const awareness = new BaseAwareness( doc );
			const setLocalStateField = vi.spyOn(
				awareness,
				'setLocalStateField'
			);

			awareness.setUp();
			expect(
				awareness.getLocalStateField( 'collaboratorInfo' )
			).toBeNull();

			// Wait for async operations
			await Promise.resolve();

			const collaboratorInfo =
				awareness.getLocalStateField( 'collaboratorInfo' );
			expect( collaboratorInfo ).toBeDefined();
			expect( collaboratorInfo?.id ).toBe( 1 );
			expect( collaboratorInfo?.name ).toBe( 'Test User' );
			expect( collaboratorInfo?.browserType ).toBe( 'Chrome' );
			expect( collaboratorInfo?.enteredAt ).toBe( 1704067200000 );
			expect( setLocalStateField ).toHaveBeenCalledTimes( 1 );
		} );

		test( 'keeps when the collaborator entered, for an awareness that replaces another one', async () => {
			const awareness = new BaseAwareness( doc );
			// The state of the replaced awareness, see the sync manager.
			awareness.setLocalState( {
				collaboratorInfo: {
					...createMockCollaboratorInfo(),
					enteredAt: 1000,
				},
			} );

			awareness.setUp();
			await Promise.resolve();

			expect(
				awareness.getLocalStateField( 'collaboratorInfo' )?.enteredAt
			).toBe( 1000 );
		} );

		test( 'does not keep when another user entered', async () => {
			const awareness = new BaseAwareness( doc );
			awareness.setLocalState( {
				collaboratorInfo: {
					...createMockCollaboratorInfo(),
					id: 2,
					enteredAt: 1000,
				},
			} );

			awareness.setUp();
			await Promise.resolve();

			expect(
				awareness.getLocalStateField( 'collaboratorInfo' )?.enteredAt
			).toBe( 1704067200000 );
		} );

		test( 'keeps the fallback identity when user resolution fails', async () => {
			( resolveSelect as Mock ).mockReturnValue( {
				getCurrentUser: vi.fn().mockRejectedValue( new Error() ),
			} );
			const awareness = new BaseAwareness( doc );

			awareness.setUp();
			await Promise.resolve();

			const collaboratorInfo =
				awareness.getLocalStateField( 'collaboratorInfo' );
			expect( collaboratorInfo ).toMatchObject( {
				id: null,
				name: 'Anonymous User',
				slug: `anonymous-${ doc.clientID }`,
			} );
		} );

		test( 'keeps the fallback identity for an invalid user response', async () => {
			( resolveSelect as Mock ).mockReturnValue( {
				getCurrentUser: vi.fn().mockResolvedValue( { id: 1 } ),
			} );
			const awareness = new BaseAwareness( doc );

			awareness.setUp();
			await Promise.resolve();

			expect(
				awareness.getLocalStateField( 'collaboratorInfo' )
			).toMatchObject( {
				id: null,
				name: 'Anonymous User',
			} );
		} );
	} );

	describe( 'baseEqualityFieldChecks', () => {
		test( 'should have userInfo equality check', () => {
			expect( baseEqualityFieldChecks.collaboratorInfo ).toBe(
				areCollaboratorInfosEqual
			);
		} );
	} );
} );

describe( 'BaseAwarenessState', () => {
	/**
	 * Concrete implementation for testing the abstract class
	 */
	class TestBaseAwarenessState extends BaseAwarenessState< BaseState > {
		protected equalityFieldChecks = {
			collaboratorInfo: areCollaboratorInfosEqual,
		};
	}

	let doc: Y.Doc;

	beforeEach( () => {
		vi.useFakeTimers();
		doc = new Y.Doc();

		mockUserAgent(
			'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
		);

		vi.spyOn( Date, 'now' ).mockReturnValue( 1704067200000 );

		( resolveSelect as Mock ).mockReturnValue( {
			getCurrentUser: vi
				.fn()
				.mockResolvedValue( createMockCollaboratorInfo() ),
		} );
	} );

	afterEach( () => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		doc.destroy();
	} );

	describe( 'onSetUp', () => {
		test( 'should call setCurrentUserInfo', async () => {
			const awareness = new TestBaseAwarenessState( doc );

			awareness.setUp();
			await Promise.resolve();

			expect( resolveSelect ).toHaveBeenCalledWith( 'core' );
		} );

		test( 'should set collaboratorInfo for other users', async () => {
			// Set up another user state first
			const doc2 = new Y.Doc();
			const awareness = new TestBaseAwarenessState( doc );

			// Manually add another user's state
			awareness.setLocalStateField( 'collaboratorInfo', {
				id: 2,
				name: 'Other User',
				slug: 'other-user',
				avatar_urls: mockAvatarUrls,
				browserType: 'Firefox',
				enteredAt: 1704067200000,
			} );

			awareness.setUp();
			await Promise.resolve();

			const collaboratorInfo =
				awareness.getLocalStateField( 'collaboratorInfo' );
			expect( collaboratorInfo ).toBeDefined();

			doc2.destroy();
		} );
	} );

	describe( 'getLocalStateField', () => {
		test( 'should return null when field not set', () => {
			const awareness = new TestBaseAwarenessState( doc );
			expect(
				awareness.getLocalStateField( 'collaboratorInfo' )
			).toBeNull();
		} );

		test( 'should return collaboratorInfo after setUp', async () => {
			const awareness = new TestBaseAwarenessState( doc );
			awareness.setUp();
			await Promise.resolve();

			const collaboratorInfo =
				awareness.getLocalStateField( 'collaboratorInfo' );
			expect( collaboratorInfo ).not.toBeNull();
			expect( collaboratorInfo?.name ).toBe( 'Test User' );
		} );
	} );

	describe( 'setLocalStateField', () => {
		test( 'should set collaboratorInfo field', () => {
			const awareness = new TestBaseAwarenessState( doc );
			const collaboratorInfo: CollaboratorInfo = {
				id: 42,
				name: 'Custom User',
				slug: 'custom-user',
				avatar_urls: mockAvatarUrls,
				browserType: 'Safari',
				enteredAt: 1704067200000,
			};

			awareness.setLocalStateField(
				'collaboratorInfo',
				collaboratorInfo
			);

			expect(
				awareness.getLocalStateField( 'collaboratorInfo' )
			).toEqual( collaboratorInfo );
		} );

		test( 'should not update if collaboratorInfo is equal', () => {
			const awareness = new TestBaseAwarenessState( doc );
			const collaboratorInfo: CollaboratorInfo = {
				id: 42,
				name: 'Custom User',
				slug: 'custom-user',
				avatar_urls: mockAvatarUrls,
				browserType: 'Safari',
				enteredAt: 1704067200000,
			};

			awareness.setLocalStateField(
				'collaboratorInfo',
				collaboratorInfo
			);

			// Subscribe to detect updates
			const callback = vi.fn();
			awareness.onStateChange( callback );

			// Set same collaboratorInfo
			awareness.setLocalStateField( 'collaboratorInfo', {
				...collaboratorInfo,
			} );

			// Trigger awareness change event to test if callback is called
			awareness.emit( 'change', [
				{
					added: [],
					updated: [ awareness.clientID ],
					removed: [],
				},
			] );

			// Callback should not be called for equal values
			expect( callback ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'state subscription', () => {
		test( 'should notify subscribers on state change', async () => {
			const awareness = new TestBaseAwarenessState( doc );
			const callback = vi.fn();

			awareness.onStateChange( callback );
			awareness.setUp();
			await Promise.resolve();

			// Trigger awareness change event
			awareness.emit( 'change', [
				{
					added: [],
					updated: [ awareness.clientID ],
					removed: [],
				},
			] );

			expect( callback ).toHaveBeenCalled();
		} );

		test( 'should include enhanced state with isMe and isConnected', async () => {
			const awareness = new TestBaseAwarenessState( doc );
			let receivedStates: any[] = [];

			awareness.onStateChange( ( states ) => {
				receivedStates = states;
			} );

			awareness.setUp();
			await Promise.resolve();

			// Trigger awareness change event
			awareness.emit( 'change', [
				{
					added: [],
					updated: [ awareness.clientID ],
					removed: [],
				},
			] );

			expect( receivedStates.length ).toBeGreaterThan( 0 );
			const myState = receivedStates.find( ( s ) => s.isMe );
			expect( myState ).toBeDefined();
			expect( myState.isConnected ).toBe( true );
		} );
	} );
} );
