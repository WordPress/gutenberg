import { describe, expect, it, vi } from 'vitest';
import { withFakeTimers } from '../with-fake-timers';

describe( 'withFakeTimers', () => {
	it( 'keeps running animation frames requested while timers are faked', async () => {
		// Code that captured jsdom's requestAnimationFrame before the timers
		// were faked, like resize-observer-polyfill, still schedules on it.
		// jsdom runs those frames on one setInterval that it recreates only
		// once idle, so an interval created on the fake clock would be dropped
		// with it and no later frame in the file would run.
		const requestAnimationFrame = window.requestAnimationFrame;
		await withFakeTimers( async () => {
			requestAnimationFrame( () => {} );
		} );

		const onFrame = vi.fn();
		requestAnimationFrame( onFrame );

		await vi.waitFor( () => expect( onFrame ).toHaveBeenCalled() );
	} );
} );
