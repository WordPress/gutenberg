import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useRegistry } from '@wordpress/data';
import useNetworkReconnect from '../use-network-reconnect';

const mockPauseQueue = vi.fn();
const mockResumeQueue = vi.fn();

vi.mock( import( '@wordpress/data' ), ( () => ( {
	useRegistry: vi.fn(),
} ) ) as any );

vi.mock( import( '@wordpress/upload-media' ), ( () => ( {
	store: 'core/upload-media',
} ) ) as any );

vi.mock( import( '../../../lock-unlock' ), ( () => ( {
	unlock: vi.fn( () => ( {
		pauseQueue: mockPauseQueue,
		resumeQueue: mockResumeQueue,
	} ) ),
} ) ) as any );

describe( 'useNetworkReconnect', () => {
	const originalAddEventListener = window.addEventListener;
	const originalRemoveEventListener = window.removeEventListener;
	let listeners: Record< string, () => void >;

	beforeEach( () => {
		mockPauseQueue.mockClear();
		mockResumeQueue.mockClear();
		listeners = {};
		window.addEventListener = vi.fn( ( event: string, cb: any ) => {
			listeners[ event ] = cb;
		} );
		window.removeEventListener = vi.fn( ( event: string ) => {
			delete listeners[ event ];
		} );
		vi.mocked( useRegistry ).mockReturnValue( {
			dispatch: vi.fn( () => ( {} ) ),
		} as any );
	} );

	afterEach( () => {
		window.addEventListener = originalAddEventListener;
		window.removeEventListener = originalRemoveEventListener;
		delete window.__clientSideMediaProcessing;
	} );

	it( 'does nothing when client-side media processing is disabled', () => {
		window.__clientSideMediaProcessing = false;
		renderHook( () => useNetworkReconnect() );

		expect( window.addEventListener ).not.toHaveBeenCalled();
	} );

	it( 'does nothing when the flag is undefined', () => {
		renderHook( () => useNetworkReconnect() );

		expect( window.addEventListener ).not.toHaveBeenCalled();
	} );

	it( 'registers offline and online listeners when enabled', () => {
		window.__clientSideMediaProcessing = true;
		renderHook( () => useNetworkReconnect() );

		expect( window.addEventListener ).toHaveBeenCalledWith(
			'offline',
			expect.any( Function )
		);
		expect( window.addEventListener ).toHaveBeenCalledWith(
			'online',
			expect.any( Function )
		);
	} );

	it( 'pauses the queue when the offline event fires', () => {
		window.__clientSideMediaProcessing = true;
		renderHook( () => useNetworkReconnect() );

		listeners.offline();

		expect( mockPauseQueue ).toHaveBeenCalledTimes( 1 );
		expect( mockResumeQueue ).not.toHaveBeenCalled();
	} );

	it( 'resumes the queue when the online event fires', () => {
		window.__clientSideMediaProcessing = true;
		renderHook( () => useNetworkReconnect() );

		listeners.online();

		expect( mockResumeQueue ).toHaveBeenCalledTimes( 1 );
		expect( mockPauseQueue ).not.toHaveBeenCalled();
	} );

	it( 'handles multiple offline/online cycles', () => {
		window.__clientSideMediaProcessing = true;
		renderHook( () => useNetworkReconnect() );

		listeners.offline();
		listeners.online();
		listeners.offline();
		listeners.online();

		expect( mockPauseQueue ).toHaveBeenCalledTimes( 2 );
		expect( mockResumeQueue ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'removes the listeners on unmount', () => {
		window.__clientSideMediaProcessing = true;
		const { unmount } = renderHook( () => useNetworkReconnect() );

		unmount();

		expect( window.removeEventListener ).toHaveBeenCalledWith(
			'offline',
			expect.any( Function )
		);
		expect( window.removeEventListener ).toHaveBeenCalledWith(
			'online',
			expect.any( Function )
		);
		expect( listeners.offline ).toBeUndefined();
		expect( listeners.online ).toBeUndefined();
	} );
} );
