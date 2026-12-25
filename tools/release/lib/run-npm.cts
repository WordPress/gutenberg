const { once } = require( 'node:events' );
const { text } = require( 'node:stream/consumers' );
const spawn = require( 'cross-spawn' );
const onExit = require( 'signal-exit' );

module.exports = async function runNpm(
	args: string[],
	{
		cwd,
		stdio = 'pipe',
		env,
		signal: abortSignal,
	}: {
		cwd: string;
		stdio?: 'pipe' | 'inherit';
		env?: NodeJS.ProcessEnv;
		signal?: AbortSignal;
	}
) {
	abortSignal?.throwIfAborted();
	const child = spawn( 'npm', args, { cwd, stdio, env, windowsHide: true } );
	const stop = () => child.kill();
	const removeExitListener = onExit( stop );
	// Wait for npm to close before the caller restores the lockfile.
	abortSignal?.addEventListener( 'abort', stop );
	const [ [ exitCode, signal ], stdout, stderr ] = await Promise.all( [
		once( child, 'close' ),
		child.stdout ? text( child.stdout ) : '',
		child.stderr ? text( child.stderr ) : '',
	] ).finally( () => {
		removeExitListener();
		abortSignal?.removeEventListener( 'abort', stop );
	} );
	abortSignal?.throwIfAborted();
	if ( exitCode !== 0 ) {
		const result = signal
			? `signal ${ signal }`
			: `exit code ${ exitCode }`;
		throw Object.assign(
			new Error(
				[
					`npm ${ args.join( ' ' ) } failed (${ result }).`,
					stderr.trimEnd(),
					stdout.trimEnd(),
				]
					.filter( Boolean )
					.join( '\n' )
			),
			{ exitCode, signal, stdout, stderr }
		);
	}
	return { stdout };
};
