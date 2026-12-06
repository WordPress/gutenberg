const browserslist = require( 'browserslist' );
const exclusions = require( '@wordpress/polyfill/exclusions' );
const inclusions = require( '@wordpress/polyfill/inclusions' );
const replacePolyfills = require( './replace-polyfills' );

module.exports = ( api ) => {
	let wpBuildOpts = {};
	const isWPBuild = ( name ) =>
		[ 'WP_BUILD_MAIN', 'WP_BUILD_MODULE' ].some(
			( buildName ) => name === buildName
		);

	const isTestEnv = api.env() === 'test';

	api.caller( ( caller ) => {
		if ( caller && isWPBuild( caller.name ) ) {
			wpBuildOpts = { ...caller };
			return caller.name;
		}
		return undefined;
	} );

	const getPresetEnv = () => {
		const opts = {
			bugfixes: true,
			...( wpBuildOpts.addPolyfillComments
				? {
						useBuiltIns: 'usage',
						exclude: exclusions,
						include: inclusions,
						corejs: require( 'core-js/package.json' ).version,
					}
				: {} ),
		};

		if ( isTestEnv ) {
			opts.targets = {
				node: 'current',
			};
		} else {
			opts.modules = false;
			const localBrowserslistConfig =
				browserslist.findConfig( '.' ) || {};
			opts.targets = {
				browsers:
					localBrowserslistConfig.defaults ||
					require( '@wordpress/browserslist-config' ),
			};
		}

		if ( isWPBuild( wpBuildOpts.name ) ) {
			opts.modules = wpBuildOpts.modules;
		}

		return [ require.resolve( '@babel/preset-env' ), opts ];
	};

	const maybeGetPluginTransformRuntime = () => {
		if ( isTestEnv ) {
			return undefined;
		}

		const opts = {
			helpers: true,
			useESModules: false,
		};

		if ( wpBuildOpts.name === 'WP_BUILD_MODULE' ) {
			opts.useESModules = wpBuildOpts.useESModules;
		}

		return [ require.resolve( '@babel/plugin-transform-runtime' ), opts ];
	};

	return {
		presets: [
			getPresetEnv(),
			require.resolve( '@babel/preset-typescript' ),
		],
		plugins: [
			require.resolve( '@babel/plugin-syntax-import-attributes' ),
			require.resolve( '@wordpress/warning/babel-plugin' ),
			[
				require.resolve( '@babel/plugin-transform-react-jsx' ),
				{
					runtime: 'automatic',
				},
			],
			maybeGetPluginTransformRuntime(),
			wpBuildOpts.addPolyfillComments && replacePolyfills,
		].filter( Boolean ),
	};
};
