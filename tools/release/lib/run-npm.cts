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
	}: { cwd: string; stdio?: 'pipe' | 'inherit'; env?: NodeJS.ProcessEnv }
) {
	const child = spawn( 'npm', args, { cwd, stdio, env, windowsHide: true } );
	const removeExitListener = onExit( () => {
		child.kill();
	} );
	const [ [ exitCode, signal ], stdout, stderr ] = await Promise.all( [
		once( child, 'close' ),
		child.stdout ? text( child.stdout ) : '',
		child.stderr ? text( child.stderr ) : '',
	] ).finally( removeExitListener );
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
