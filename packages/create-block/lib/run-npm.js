const { once } = require( 'node:events' );
const { text } = require( 'node:stream/consumers' );
const spawn = require( 'cross-spawn' );
const onExit = require( 'signal-exit' );

module.exports = async function runNpm( args, cwd ) {
	const child = spawn( 'npm', args, { cwd, windowsHide: true } );
	const removeExitListener = onExit( () => {
		child.kill();
	} );
	try {
		const [ [ exitCode, signal ], stdout, stderr ] = await Promise.all( [
			once( child, 'close' ),
			text( child.stdout ),
			text( child.stderr ),
		] );
		if ( exitCode !== 0 ) {
			const result = signal
				? `signal ${ signal }`
				: `exit code ${ exitCode }`;
			throw new Error(
				[
					`npm ${ args.join( ' ' ) } failed (${ result }).`,
					stderr.trimEnd(),
					stdout.trimEnd(),
				]
					.filter( Boolean )
					.join( '\n' )
			);
		}
	} finally {
		removeExitListener();
	}
};
