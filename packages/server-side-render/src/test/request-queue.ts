import { describe, expect, test, vi } from 'vitest';
import { createRequestQueue } from '../request-queue';

function deferred< T = void >() {
	let resolve!: ( value: T ) => void;
	let reject!: ( error: unknown ) => void;
	const promise = new Promise< T >( ( res, rej ) => {
		resolve = res;
		reject = rej;
	} );
	return { promise, resolve, reject };
}

// Lets pending promise callbacks run.
const flush = () => new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

describe( 'createRequestQueue', () => {
	test( 'runs at most the given number of tasks at once', async () => {
		const enqueue = createRequestQueue( 2 );
		const tasks = [ 0, 1, 2, 3 ].map( () => deferred< number >() );
		const started = tasks.map( ( task ) => vi.fn( () => task.promise ) );

		const results = started.map( ( run ) => enqueue( run ) );

		expect( started.map( ( run ) => run.mock.calls.length ) ).toEqual( [
			1, 1, 0, 0,
		] );

		tasks[ 0 ].resolve( 0 );
		await flush();
		expect( started[ 2 ] ).toHaveBeenCalledTimes( 1 );
		expect( started[ 3 ] ).not.toHaveBeenCalled();

		tasks[ 1 ].resolve( 1 );
		tasks[ 2 ].resolve( 2 );
		await flush();
		expect( started[ 3 ] ).toHaveBeenCalledTimes( 1 );

		tasks[ 3 ].resolve( 3 );
		await expect( Promise.all( results ) ).resolves.toEqual( [
			0, 1, 2, 3,
		] );
	} );

	test( 'starts the next task when a task fails', async () => {
		const enqueue = createRequestQueue( 1 );
		const first = deferred();
		const second = vi.fn( () => Promise.resolve( 'second' ) );

		const firstResult = enqueue( () => first.promise );
		const secondResult = enqueue( second );

		first.reject( new Error( 'failed' ) );

		await expect( firstResult ).rejects.toThrow( 'failed' );
		await expect( secondResult ).resolves.toBe( 'second' );
	} );

	test( 'starts the next task when a task throws', async () => {
		const enqueue = createRequestQueue( 1 );

		const firstResult = enqueue( () => {
			throw new Error( 'thrown' );
		} );
		const secondResult = enqueue( () => Promise.resolve( 'second' ) );

		await expect( firstResult ).rejects.toThrow( 'thrown' );
		await expect( secondResult ).resolves.toBe( 'second' );
	} );

	test( 'drops a waiting task when its signal aborts', async () => {
		const enqueue = createRequestQueue( 1 );
		const first = deferred();
		const controller = new AbortController();
		const aborted = vi.fn( () => Promise.resolve() );
		const third = vi.fn( () => Promise.resolve( 'third' ) );

		enqueue( () => first.promise );
		const abortedResult = enqueue( aborted, controller.signal );
		const thirdResult = enqueue( third );

		controller.abort();
		await expect( abortedResult ).rejects.toMatchObject( {
			name: 'AbortError',
		} );

		first.resolve();
		await expect( thirdResult ).resolves.toBe( 'third' );
		expect( aborted ).not.toHaveBeenCalled();
	} );

	test( 'rejects at once when the signal has already aborted', async () => {
		const enqueue = createRequestQueue( 1 );
		const controller = new AbortController();
		controller.abort();
		const task = vi.fn( () => Promise.resolve() );

		await expect(
			enqueue( task, controller.signal )
		).rejects.toMatchObject( { name: 'AbortError' } );
		expect( task ).not.toHaveBeenCalled();
	} );

	test( 'leaves a running task to its own signal handling', async () => {
		const enqueue = createRequestQueue( 1 );
		const controller = new AbortController();
		const running = deferred< string >();

		const result = enqueue( () => running.promise, controller.signal );
		controller.abort();
		running.resolve( 'done' );

		await expect( result ).resolves.toBe( 'done' );
	} );
} );
