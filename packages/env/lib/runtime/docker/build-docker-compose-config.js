'use strict';
const fs = require( 'fs' );
const path = require( 'path' );
const { hasSameCoreSource } = require( './wordpress' );
const { dbEnv } = require( '../../config' );
const getHostUser = require( './get-host-user' );

/**
 * @typedef {import('../../config').WPConfig} WPConfig
 * @typedef {import('../../config').WPEnvironmentConfig} WPEnvironmentConfig
 */

/**
 * Gets the volume mounts for an individual service.
 *
 * @param {string}              workDirectoryPath The working directory for wp-env.
 * @param {WPEnvironmentConfig} config            The service config to get the mounts from.
 * @param {string}              hostUsername      The username of the host running wp-env.
 * @param {string}              wordpressDefault  The default internal path for the WordPress
 *                                                source code (such as tests-wordpress).
 *
 * @return {string[]} An array of volumes to mount in string format.
 */
function getMounts(
	workDirectoryPath,
	config,
	hostUsername,
	wordpressDefault = 'wordpress'
) {
	// Top-level WordPress directory mounts (like wp-content/themes)
	const directoryMounts = Object.entries( config.mappings ).map(
		( [ wpDir, source ] ) => `${ source.path }:/var/www/html/${ wpDir }`
	);

	const pluginMounts = config.pluginSources.map(
		( source ) =>
			`${ source.path }:/var/www/html/wp-content/plugins/${ source.basename }`
	);

	const themeMounts = config.themeSources.map(
		( source ) =>
			`${ source.path }:/var/www/html/wp-content/themes/${ source.basename }`
	);

	const userHomeMount =
		wordpressDefault === 'wordpress'
			? `user-home:/home/${ hostUsername }`
			: `tests-user-home:/home/${ hostUsername }`;

	const corePHPUnitMount = `${ path.join(
		workDirectoryPath,
		wordpressDefault === 'wordpress'
			? 'WordPress-PHPUnit'
			: 'tests-WordPress-PHPUnit',
		'tests',
		'phpunit'
	) }:/wordpress-phpunit`;

	const coreMount = `${
		config.coreSource ? config.coreSource.path : wordpressDefault
	}:/var/www/html`;

	return [
		...new Set( [
			coreMount, // Must be first because of some operations later that expect it to be!
			corePHPUnitMount,
			userHomeMount,
			...directoryMounts,
			...pluginMounts,
			...themeMounts,
		] ),
	];
}

/**
 * The database healthcheck, shared by the development and tests databases.
 *
 * MariaDB's `healthcheck.sh` runs when the image can use it: --connect
 * verifies a TCP connection and that the entrypoint has finished, and
 * --innodb_initialized ensures InnoDB is fully initialized. It connects as a
 * healthcheck user whose credentials the entrypoint writes to
 * `.my-healthcheck.cnf` in the data directory, and the MARIADB_AUTO_UPGRADE env
 * var ensures that user exists for existing installations.
 *
 * Images for older MariaDB versions may predate that user or the script (the
 * script was added to the images in 2022 and the user in 2023, and older tags
 * were never rebuilt). The file is in the data volume and the script is in the
 * image, so an older image can find a file a newer one left behind. The script
 * is used only when both exist, and the server is pinged over TCP otherwise,
 * with `mariadb-admin` (11.0+ only ships this name) or `mysqladmin` (versions
 * before 10.4 only ship this name). The image is checked at runtime rather
 * than by its tag, so every version, including `lts` and `latest`, uses the
 * same check. Using 127.0.0.1 rather than localhost avoids the Unix socket,
 * which the temporary server used to initialize a new volume answers before
 * the real server is listening.
 *
 * Timing is generous to support slow CI environments.
 */
const MARIADB_HEALTHCHECK = {
	test: [
		'CMD-SHELL',
		'if [ -f /var/lib/mysql/.my-healthcheck.cnf ] && command -v healthcheck.sh > /dev/null; then healthcheck.sh --connect --innodb_initialized; else "$$(command -v mariadb-admin || echo mysqladmin)" ping -h 127.0.0.1 --protocol=tcp -uroot -p"$$MYSQL_ROOT_PASSWORD"; fi',
	],
	interval: '5s',
	timeout: '10s',
	retries: 12,
	start_period: '60s',
};

/**
 * Creates a docker-compose config object which, when serialized into a
 * docker-compose.yml file, tells docker-compose how to run the environment.
 *
 * @param {WPConfig} config A wp-env config object.
 *
 * @return {Object} A docker-compose config object, ready to serialize into YAML.
 */
module.exports = function buildDockerComposeConfig( config ) {
	const testsEnabled = config.testsEnvironment !== false;

	// Since we are mounting files from the host operating system
	// we want to create the host user in some of our containers.
	// This ensures ownership parity and lets us access files
	// and folders between the containers and the host.
	const hostUser = getHostUser();

	// Apache refuses to start when its user is root, and WP-CLI refuses to run
	// as root unless told otherwise. When the host user is root, as in some CI
	// runners, serve pages as the image's default user and let WP-CLI run.
	const isRootUser = hostUser.uid === '0';
	const apacheUserEnvironment = {
		APACHE_RUN_USER: isRootUser ? 'www-data' : '#' + hostUser.uid,
		APACHE_RUN_GROUP: isRootUser ? 'www-data' : '#' + hostUser.gid,
	};
	const cliUserEnvironment = isRootUser ? { WP_CLI_ALLOW_ROOT: '1' } : {};

	const developmentMounts = getMounts(
		config.workDirectoryPath,
		config.env.development,
		hostUser.name
	);
	const testsMounts = testsEnabled
		? getMounts(
				config.workDirectoryPath,
				config.env.tests,
				hostUser.name,
				'tests-wordpress'
			)
		: [];

	// We use a custom Dockerfile in order to make sure that
	// the current host user exists inside the container.
	const imageBuildArgs = {
		HOST_USERNAME: hostUser.name,
		HOST_UID: hostUser.uid,
		HOST_GID: hostUser.gid,
	};

	// When both tests and development reference the same WP source, we need to
	// ensure that tests pulls from a copy of the files so that it maintains
	// a separate DB and config. Additionally, if the source type is local we
	// need to ensure:
	//
	// 1. That changes the user makes within the "core" directory are
	//    served in both the development and tests environments.
	// 2. That the development and tests environment use separate
	//    databases and `wp-content/uploads`.
	//
	// To do this we copy the local "core" files ($wordpress) to a tests
	// directory ($tests-wordpress) and instruct the tests environment
	// to source its files like so:
	//
	// - wp-config.php        <- $tests-wordpress/wp-config.php
	// - wp-config-sample.php <- $tests-wordpress/wp-config.php
	// - wp-content           <- $tests-wordpress/wp-content
	// - *                    <- $wordpress/*
	//
	// https://github.com/WordPress/gutenberg/issues/21164
	if (
		testsEnabled &&
		config.env.development.coreSource &&
		hasSameCoreSource( [ config.env.development, config.env.tests ] )
	) {
		const wpSource = config.env.development.coreSource;
		testsMounts.shift(); // Remove normal core mount.
		testsMounts.unshift(
			...[
				`${ wpSource.testsPath }:/var/www/html`,
				...( wpSource.type === 'local'
					? fs
							.readdirSync( wpSource.path )
							.filter(
								( filename ) =>
									filename !== 'wp-config.php' &&
									filename !== 'wp-config-sample.php' &&
									filename !== 'wp-content'
							)
							.map(
								( filename ) =>
									`${ path.join(
										wpSource.path,
										filename
									) }:/var/www/html/${ filename }`
							)
					: [] ),
			]
		);
	}

	// Set the default ports based on the config values.
	const developmentPorts = `\${WP_ENV_PORT:-${ config.env.development.port }}:80`;
	const developmentMysqlPorts = `\${WP_ENV_MYSQL_PORT:-${
		config.env.development.mysqlPort ?? ''
	}}:3306`;

	const developmentPhpmyadminPorts = `\${WP_ENV_PHPMYADMIN_PORT:-${
		config.env.development.phpmyadminPort ?? ''
	}}:80`;

	// Build the services object, conditionally including tests services.
	const services = {
		mysql: {
			image: dbEnv.getMariaDBImage(
				config.env.development.mariadbVersion
			),
			ports: [ developmentMysqlPorts ],
			environment: {
				MYSQL_ROOT_HOST: '%',
				MYSQL_ROOT_PASSWORD: dbEnv.credentials.WORDPRESS_DB_PASSWORD,
				MYSQL_DATABASE: dbEnv.development.WORDPRESS_DB_NAME,
				// Ensures healthcheck user is created for existing installations.
				MARIADB_AUTO_UPGRADE: '1',
			},
			volumes: [ 'mysql:/var/lib/mysql' ],
			healthcheck: MARIADB_HEALTHCHECK,
		},
		wordpress: {
			depends_on: {
				mysql: {
					condition: 'service_healthy',
				},
			},
			build: {
				context: '.',
				dockerfile: 'WordPress.Dockerfile',
				args: imageBuildArgs,
			},
			ports: [ developmentPorts ],
			environment: {
				...apacheUserEnvironment,
				...dbEnv.credentials,
				...dbEnv.development,
				WP_TESTS_DIR: '/wordpress-phpunit',
			},
			volumes: developmentMounts,
			extra_hosts: [ 'host.docker.internal:host-gateway' ],
		},
		cli: {
			depends_on: [ 'wordpress' ],
			build: {
				context: '.',
				dockerfile: 'CLI.Dockerfile',
				args: imageBuildArgs,
			},
			volumes: developmentMounts,
			user: hostUser.fullUser,
			environment: {
				...cliUserEnvironment,
				...dbEnv.credentials,
				...dbEnv.development,
				WP_TESTS_DIR: '/wordpress-phpunit',
			},
			extra_hosts: [ 'host.docker.internal:host-gateway' ],
		},
	};

	// Only define the services that will be started. Pulling images, stopping,
	// destroying, and checking for missing images all act on every service in
	// this file, so a phpMyAdmin that is defined but disabled would still have
	// its image downloaded and be reported as missing when a pull fails.
	if ( config.env.development.phpmyadmin ) {
		services.phpmyadmin = {
			image: 'phpmyadmin',
			ports: [ developmentPhpmyadminPorts ],
			environment: {
				PMA_PORT: 3306,
				PMA_HOST: 'mysql',
				PMA_USER: 'root',
				PMA_PASSWORD: 'password',
			},
		};
	}

	const volumes = {
		...( ! config.env.development.coreSource && { wordpress: {} } ),
		mysql: {},
		'user-home': {},
	};

	if ( testsEnabled ) {
		const testsPorts = `\${WP_ENV_TESTS_PORT:-${ config.env.tests.port }}:80`;
		const testsMysqlPorts = `\${WP_ENV_TESTS_MYSQL_PORT:-${
			config.env.tests.mysqlPort ?? ''
		}}:3306`;
		const testsPhpmyadminPorts = `\${WP_ENV_TESTS_PHPMYADMIN_PORT:-${
			config.env.tests.phpmyadminPort ?? ''
		}}:80`;

		services[ 'tests-mysql' ] = {
			image: dbEnv.getMariaDBImage( config.env.tests.mariadbVersion ),
			ports: [ testsMysqlPorts ],
			environment: {
				MYSQL_ROOT_HOST: '%',
				MYSQL_ROOT_PASSWORD: dbEnv.credentials.WORDPRESS_DB_PASSWORD,
				MYSQL_DATABASE: dbEnv.tests.WORDPRESS_DB_NAME,
				// Ensures healthcheck user is created for existing installations.
				MARIADB_AUTO_UPGRADE: '1',
			},
			volumes: [ 'mysql-test:/var/lib/mysql' ],
			healthcheck: MARIADB_HEALTHCHECK,
		};
		services[ 'tests-wordpress' ] = {
			depends_on: {
				'tests-mysql': {
					condition: 'service_healthy',
				},
			},
			build: {
				context: '.',
				dockerfile: 'Tests-WordPress.Dockerfile',
				args: imageBuildArgs,
			},
			ports: [ testsPorts ],
			environment: {
				...apacheUserEnvironment,
				...dbEnv.credentials,
				...dbEnv.tests,
				WP_TESTS_DIR: '/wordpress-phpunit',
			},
			volumes: testsMounts,
			extra_hosts: [ 'host.docker.internal:host-gateway' ],
		};
		services[ 'tests-cli' ] = {
			depends_on: [ 'tests-wordpress' ],
			build: {
				context: '.',
				dockerfile: 'Tests-CLI.Dockerfile',
				args: imageBuildArgs,
			},
			volumes: testsMounts,
			user: hostUser.fullUser,
			environment: {
				...cliUserEnvironment,
				...dbEnv.credentials,
				...dbEnv.tests,
				WP_TESTS_DIR: '/wordpress-phpunit',
			},
			extra_hosts: [ 'host.docker.internal:host-gateway' ],
		};
		if ( config.env.tests.phpmyadmin ) {
			services[ 'tests-phpmyadmin' ] = {
				image: 'phpmyadmin',
				ports: [ testsPhpmyadminPorts ],
				environment: {
					PMA_PORT: 3306,
					PMA_HOST: 'tests-mysql',
					PMA_USER: 'root',
					PMA_PASSWORD: 'password',
				},
			};
		}

		if ( ! config.env.tests.coreSource ) {
			volumes[ 'tests-wordpress' ] = {};
		}
		volumes[ 'mysql-test' ] = {};
		volumes[ 'tests-user-home' ] = {};
	}

	return { services, volumes };
};
