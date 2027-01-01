import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { ConnectionError, ConnectionStatus } from '@wordpress/core-data';
import { useRetryCountdown } from '../use-retry-countdown';

function createConnectionError( code: string ): ConnectionError {
	return Object.assign( new Error( code ), {
		name: 'ConnectionError',
		code: code as ConnectionError[ 'code' ],
	} );
}

function renderCountdown( initialStatus: ConnectionStatus ) {
	return renderHook(
		( status: ConnectionStatus ) => useRetryCountdown( status ),
		{ initialProps: initialStatus }
	);
}

describe( 'useRetryCountdown', () => {
	beforeEach( () => {
		vi.useFakeTimers();
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	it( 'clears the countdown when a retry ends in a terminal error', () => {
		const { result, rerender } = renderCountdown( {
			status: 'disconnected',
			willAutoRetryInMs: 5000,
		} );

		rerender( { status: 'connecting' } );
		expect( result.current.secondsRemaining ).toBe( 5 );

		rerender( {
			status: 'disconnected',
			error: createConnectionError( 'protocol-mismatch' ),
		} );
		expect( result.current.secondsRemaining ).toBeUndefined();
	} );

	it( 'keeps the countdown on a disconnected status without an error or retry delay', () => {
		const { result, rerender } = renderCountdown( {
			status: 'disconnected',
			willAutoRetryInMs: 5000,
		} );

		rerender( { status: 'disconnected' } );

		expect( result.current.secondsRemaining ).toBe( 5 );
	} );

	it( 'keeps counting down when a disconnected status has both an error and willAutoRetryInMs', () => {
		const { result, rerender } = renderCountdown( {
			status: 'disconnected',
			willAutoRetryInMs: 5000,
		} );

		rerender( {
			status: 'disconnected',
			error: createConnectionError( 'unknown-error' ),
			willAutoRetryInMs: 10000,
		} );

		// Subsequent retries wait 500ms on "Retrying…" before starting the next countdown.
		act( () => {
			vi.advanceTimersByTime( 500 );
		} );
		expect( result.current.secondsRemaining ).toBe( 10 );
	} );
} );
