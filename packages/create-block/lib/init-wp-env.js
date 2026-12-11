const { join } = require( 'path' );
const { writeFile } = require( 'fs' ).promises;
const { info } = require( './log' );
const runNpm = require( './run-npm' );

module.exports = async ( { rootDirectory } ) => {
	info( '' );
	info(
		'Installing `@wordpress/env` package. It might take a couple of minutes...'
	);
	await runNpm(
		[ 'install', '@wordpress/env', '--save-dev' ],
		rootDirectory
	);

	info( '' );
	info( 'Configuring `@wordpress/env`...' );
	await writeFile(
		join( rootDirectory, '.wp-env.json' ),
		JSON.stringify(
			{
				core: 'WordPress/WordPress',
				plugins: [ '.' ],
			},
			null,
			'\t'
		)
	);
};
