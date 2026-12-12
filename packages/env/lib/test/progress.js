import { PassThrough } from 'node:stream';
import { stripVTControlCharacters } from 'node:util';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import createProgress from '../progress';

beforeEach( () => {
	vi.stubEnv( 'CI', undefined );
	vi.stubEnv( 'TERM', 'xterm-256color' );
	vi.stubEnv( 'NO_COLOR', '1' );
	vi.stubEnv( 'FORCE_COLOR', undefined );
} );

afterEach( () => {
	vi.useRealTimers();
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
} );

it( 'limits terminal progress updates and skips accumulated lifecycle output', () => {
	const stream = { isTTY: true, write: vi.fn() };
	vi.useFakeTimers();
	const progress = createProgress( stream );

	progress.start();
	progress.text = 'Downloading 0%';
	progress.text = 'Downloading 12%';
	vi.advanceTimersByTime( 100 );
	progress.text = 'Executing lifecycle script\nverbose script output';
	vi.advanceTimersByTime( 399 );
	expect( stream.write ).toHaveBeenCalledTimes( 1 );
	vi.advanceTimersByTime( 1 );
	progress.stop();
	progress.text = 'Prompt in progress';

	expect( stream.write.mock.calls ).toEqual( [
		[ '- Downloading 0%\n' ],
		[ '- Executing lifecycle script\n' ],
	] );
} );

it( 'cancels pending progress when it writes a final status', () => {
	vi.useFakeTimers();
	const stream = Object.assign( new PassThrough(), { isTTY: true } );
	const write = vi.spyOn( stream, 'write' );
	const progress = createProgress( stream );

	progress.start();
	progress.text = 'Reading configuration.';
	progress.text = 'Starting WordPress.';
	progress.succeed( 'WordPress is ready.' );
	vi.advanceTimersByTime( 500 );

	expect(
		write.mock.calls.map( ( [ line ] ) => stripVTControlCharacters( line ) )
	).toEqual( [ '- Reading configuration.\n', '✔ WordPress is ready.\n' ] );
} );

it( 'writes explicitly started progress and final status to a pipe', () => {
	const stream = new PassThrough();
	const write = vi.spyOn( stream, 'write' );
	const progress = createProgress( stream );

	progress.start();
	progress.text = 'Preparing WordPress.';
	progress.start();
	progress.text = 'Done!';
	progress.prefixText = 'WordPress is ready.\n\n';
	progress.succeed();

	expect( write.mock.calls ).toEqual( [
		[ '- Preparing WordPress.\n' ],
		[ 'WordPress is ready.\n\n ✔ Done!\n' ],
	] );
} );

it( 'writes failures even when progress was never started', () => {
	const stream = new PassThrough();
	const write = vi.spyOn( stream, 'write' );

	createProgress( stream ).fail( 'Invalid configuration.' );

	expect( write ).toHaveBeenCalledExactlyOnceWith(
		'✖ Invalid configuration.\n'
	);
} );
