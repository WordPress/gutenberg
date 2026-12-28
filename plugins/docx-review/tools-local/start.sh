#!/usr/bin/env bash
# Starts a local WordPress with this branch's Gutenberg and the Docx Review
# plugin. Safe to run again: every step checks whether it is already done.
#
#   tools-local/start.sh          start (or repair) everything
#   tools-local/start.sh --reset  drop the database and install again
#
# Site: http://localhost:8899   Users: admin/password, editor/password,
# author/password. For local testing only.
set -euo pipefail

PLUGIN_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )/.." && pwd )"
GUTENBERG_DIR="$( cd "$PLUGIN_DIR/../.." && pwd )"
CORE_SRC="${WP_CORE_SRC:-/home/user/wordpress/wordpress}"
RUN_DIR="${WP_RUN_DIR:-/home/user/wp-run}"
PORT="${WP_PORT:-8899}"
WP_DIR="$RUN_DIR/wordpress"
DB_DIR="$RUN_DIR/mysql"
SOCK="$RUN_DIR/mysqld.sock"
SQL=( mariadb --no-defaults --socket="$SOCK" -uroot )

mkdir -p "$RUN_DIR"

# Database, private to this folder: a socket and no TCP port.
if ! mariadb-admin --no-defaults --socket="$SOCK" -uroot ping > /dev/null 2>&1; then
	if [ ! -d "$DB_DIR/mysql" ]; then
		mkdir -p "$DB_DIR"
		mariadb-install-db --no-defaults --user=root --datadir="$DB_DIR" \
			--auth-root-authentication-method=normal > "$RUN_DIR/db-install.log" 2>&1
	fi
	setsid nohup mariadbd --no-defaults --user=root --datadir="$DB_DIR" \
		--socket="$SOCK" --skip-networking --pid-file="$RUN_DIR/mysqld.pid" \
		--innodb-flush-log-at-trx-commit=0 --max-allowed-packet=256M \
		> "$RUN_DIR/mysqld.log" 2>&1 < /dev/null &
	for _ in $( seq 60 ); do
		mariadb-admin --no-defaults --socket="$SOCK" -uroot ping > /dev/null 2>&1 && break
		sleep 0.5
	done
fi
if [ "${1:-}" = '--reset' ]; then
	"${SQL[@]}" -e 'DROP DATABASE IF EXISTS wordpress'
fi
"${SQL[@]}" -e 'CREATE DATABASE IF NOT EXISTS wordpress DEFAULT CHARACTER SET utf8mb4'

# WordPress, copied so the clone is never changed.
if [ ! -f "$WP_DIR/wp-load.php" ]; then
	mkdir -p "$WP_DIR"
	( cd "$CORE_SRC" && tar --exclude=.git -cf - . ) | tar -xf - -C "$WP_DIR"
fi
mkdir -p "$WP_DIR/wp-content/plugins" "$WP_DIR/wp-content/mu-plugins"
ln -sfn "$GUTENBERG_DIR" "$WP_DIR/wp-content/plugins/gutenberg"
ln -sfn "$PLUGIN_DIR" "$WP_DIR/wp-content/plugins/docx-review"

cat > "$WP_DIR/wp-config.php" <<PHP
<?php
define( 'DB_NAME', 'wordpress' );
define( 'DB_USER', 'root' );
define( 'DB_PASSWORD', '' );
define( 'DB_HOST', 'localhost:$SOCK' );
define( 'DB_CHARSET', 'utf8mb4' );
define( 'DB_COLLATE', '' );
foreach ( array( 'AUTH_KEY', 'SECURE_AUTH_KEY', 'LOGGED_IN_KEY', 'NONCE_KEY', 'AUTH_SALT', 'SECURE_AUTH_SALT', 'LOGGED_IN_SALT', 'NONCE_SALT' ) as \$name ) {
	define( \$name, 'local-testing-only-' . \$name );
}
\$table_prefix = 'wp_';
define( 'WP_HOME', 'http://localhost:$PORT' );
define( 'WP_SITEURL', 'http://localhost:$PORT' );
define( 'WP_DEBUG', true );
define( 'WP_DEBUG_LOG', '$RUN_DIR/debug.log' );
define( 'WP_DEBUG_DISPLAY', false );
define( 'WP_ENVIRONMENT_TYPE', 'local' );
define( 'WP_HTTP_BLOCK_EXTERNAL', true );
define( 'DISABLE_WP_CRON', true );
define( 'AUTOMATIC_UPDATER_DISABLED', true );
define( 'WP_MEMORY_LIMIT', '512M' );
if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', __DIR__ . '/' );
}
require_once ABSPATH . 'wp-settings.php';
PHP

cat > "$WP_DIR/wp-content/mu-plugins/local-testing.php" <<'PHP'
<?php
// Local testing: no mail, no avatar requests to the network.
add_filter( 'pre_wp_mail', '__return_true' );
add_filter( 'pre_option_show_avatars', '__return_zero' );
PHP

# What `php -S` serves: real files as they are, everything else through WordPress.
cat > "$RUN_DIR/router.php" <<'PHP'
<?php
$root = __DIR__ . '/wordpress';
$path = rawurldecode( (string) parse_url( $_SERVER['REQUEST_URI'], PHP_URL_PATH ) );
if ( str_contains( $path, '/..' ) ) {
	http_response_code( 403 );
	return true;
}
if ( is_dir( $root . $path ) && is_file( rtrim( $root . $path, '/' ) . '/index.php' ) && '/' !== substr( $path, -1 ) ) {
	header( 'Location: ' . $path . '/' );
	return true;
}
if ( '/' !== $path && file_exists( $root . $path ) ) {
	return false;
}
$_SERVER['SCRIPT_NAME'] = '/index.php';
chdir( $root );
require $root . '/index.php';
PHP

( cd "$WP_DIR" && php -d memory_limit=512M "$PLUGIN_DIR/tools-local/install.php" )

if ! curl -s -o /dev/null --max-time 5 --noproxy '*' "http://localhost:$PORT/wp-login.php"; then
	cd "$WP_DIR"
	PHP_CLI_SERVER_WORKERS=4 setsid nohup php \
		-d memory_limit=512M -d upload_max_filesize=64M -d post_max_size=100M \
		-d opcache.enable=1 -d opcache.enable_cli=1 -d max_execution_time=300 \
		-S "localhost:$PORT" -t "$WP_DIR" "$RUN_DIR/router.php" \
		> "$RUN_DIR/php.log" 2>&1 < /dev/null &
	for _ in $( seq 40 ); do
		curl -s -o /dev/null --max-time 5 --noproxy '*' "http://localhost:$PORT/wp-login.php" && break
		sleep 0.5
	done
fi
echo "WordPress is running at http://localhost:$PORT (admin / password)"
