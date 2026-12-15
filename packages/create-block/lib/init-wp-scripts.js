const { info } = require( './log' );
const runNpm = require( './run-npm' );

module.exports = async ( { rootDirectory } ) => {
	info( '' );
	info(
		'Installing `@wordpress/scripts` package. It might take a couple of minutes...'
	);
	await runNpm(
		[ 'install', '@wordpress/scripts', '--save-dev' ],
		rootDirectory
	);

	info( '' );
	info( 'Formatting JavaScript files.' );
	await runNpm( [ 'run', 'format' ], rootDirectory );

	info( '' );
	info( 'Compiling block and generating blocks manifest.' );
	await runNpm( [ 'run', 'build' ], rootDirectory );
};
