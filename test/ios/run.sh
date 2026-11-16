#!/usr/bin/env bash
# Runs the iOS tests against the plugin in this checkout on an iOS
# simulator. Needs macOS with Xcode, xcodegen, PHP with SQLite and a
# built plugin (npm run build). Set WP_PORT to serve WordPress on
# another port and SIMULATOR_UDID to pick a device.
set -euo pipefail

# Steps print like the performance tests: elapsed time, then the step.
step() {
	printf '\n[%02d:%02d] ▶ %s\n' $(( SECONDS / 60 )) $(( SECONDS % 60 )) "$*"
}

cd "$( dirname "$0" )/../.."

PORT="${WP_PORT:-9400}"
export WP_BASE_URL="http://127.0.0.1:${PORT}"

# A booted iPhone if there is one, otherwise an iPhone on the newest iOS.
UDID="${SIMULATOR_UDID:-$( xcrun simctl list devices available -j | python3 -c '
import json, re, sys
runtimes = json.load( sys.stdin )[ "devices" ]
# Runtime identifiers end in the version, like SimRuntime.iOS-26-2.
def version( runtime ):
	return [ int( part ) for part in re.findall( r"\d+", runtime.split( ".iOS-" )[ -1 ] ) ]
phones = [
	device
	for runtime in sorted( ( r for r in runtimes if ".iOS-" in r ), key=version )
	for device in runtimes[ runtime ] if device[ "name" ].startswith( "iPhone" )
]
booted = [ device for device in phones if device[ "state" ] == "Booted" ]
devices = booted or phones
if not devices:
	sys.exit( "No available iPhone simulator" )
print( devices[ -1 ][ "udid" ] )
' )}"
[ -n "$UDID" ] || exit 1
step "Booting simulator $UDID"
# The boot goes on in the background while WordPress starts.
xcrun simctl boot "$UDID" 2>/dev/null || true
# WordPress runs on PHP's built-in server with SQLite, set up fresh on
# every run.
step "Starting WordPress"
ROOT="$PWD"
CACHE="$ROOT/test/ios/build/cache"
WP_DIR="$ROOT/test/ios/build/wordpress"
mkdir -p "$CACHE"
step "Downloading WP-CLI and SQLite"
# A failed download leaves no file behind, so the next run tries again.
fetch() { [ -f "$2" ] || { curl -sSLf -o "$2.part" "$1" && mv "$2.part" "$2"; }; }
fetch https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar "$CACHE/wp-cli.phar"
fetch https://downloads.wordpress.org/plugin/sqlite-database-integration.latest-stable.zip "$CACHE/sqlite.zip"
# Without the JIT: compiling WordPress takes longer than running it.
wp() { php -d memory_limit=512M -d opcache.jit=disable "$CACHE/wp-cli.phar" --path="$WP_DIR" --quiet "$@"; }
rm -rf "$WP_DIR"
# The same WordPress as the end-to-end tests: a GitHub repository, with
# an optional #branch, from .wp-env.test.json.
CORE=$( python3 -c '
import json, sys
repo, _, branch = json.load( open( ".wp-env.test.json" ) )[ "core" ].partition( "#" )
if repo.count( "/" ) != 1:
	sys.exit( "Unsupported core in .wp-env.test.json: " + repo )
print( repo, branch )
' )
read -r REPO BRANCH <<< "$CORE"
step "Downloading WordPress from $REPO"
git clone --quiet --depth 1 ${BRANCH:+--branch "$BRANCH"} "https://github.com/$REPO.git" "$WP_DIR"
unzip -q "$CACHE/sqlite.zip" -d "$WP_DIR/wp-content/plugins"
SQLITE="$WP_DIR/wp-content/plugins/sqlite-database-integration"
sed -e "s#{SQLITE_IMPLEMENTATION_FOLDER_PATH}#$SQLITE#" -e "s#{SQLITE_PLUGIN}#sqlite-database-integration/load.php#" \
	"$SQLITE/db.copy" > "$WP_DIR/wp-content/db.php"
step "Installing WordPress"
wp config create --dbname=wordpress --dbuser=wordpress --dbpass=wordpress --skip-check
# No requests to other sites: a fresh site's first admin page otherwise
# checks wordpress.org for updates.
wp config set WP_HTTP_BLOCK_EXTERNAL true --raw
wp core install --url="$WP_BASE_URL" --title="iOS tests" --admin_user=admin --admin_password=password --admin_email=admin@example.com --skip-email
step "Activating the plugin"
ln -s "$ROOT" "$WP_DIR/wp-content/plugins/gutenberg"
wp plugin activate gutenberg
# The editor opens without the welcome guide or fullscreen mode.
wp user meta update 1 wp_persisted_preferences --format=json \
	"{\"core/edit-post\":{\"welcomeGuide\":false,\"fullscreenMode\":false},\"_modified\":\"$( date -u +%Y-%m-%dT%H:%M:%S+00:00 )\"}"
mkdir -p "$WP_DIR/wp-content/mu-plugins"
# A new post starts with the content argument of post-new.php, unescaped.
cat > "$WP_DIR/wp-content/mu-plugins/new-post-content.php" <<'PHP'
<?php
add_filter( 'default_content', function ( $content ) {
	return isset( $_GET['content'] ) ? wp_unslash( $_GET['content'] ) : $content;
} );
PHP
# Every request is the administrator's.
cat > "$WP_DIR/wp-content/mu-plugins/login.php" <<'PHP'
<?php
add_action( 'init', function () {
	if ( is_user_logged_in() ) {
		return;
	}
	// The admin checks this request's cookies, so set them here too.
	$expiration = time() + DAY_IN_SECONDS;
	$_COOKIE[ AUTH_COOKIE ] = wp_generate_auth_cookie( 1, $expiration, 'auth' );
	$_COOKIE[ LOGGED_IN_COOKIE ] = wp_generate_auth_cookie( 1, $expiration, 'logged_in' );
	wp_set_auth_cookie( 1, true );
	wp_set_current_user( 1 );
}, 0 );
PHP
# A block editor without an iframe, like GutenbergKit's.
cp "$ROOT/test/ios/standalone-editor.php" "$WP_DIR/wp-content/mu-plugins/"
step "Starting the server"
# Without the JIT, and with a 120 second request limit: on the CI runner,
# the first requests can take longer than the default 30 seconds.
PHP_CLI_SERVER_WORKERS=8 php -d memory_limit=512M -d max_execution_time=120 -d opcache.jit=disable -S "127.0.0.1:$PORT" -t "$WP_DIR" > "$ROOT/test/ios/build/server.log" 2>&1 &
SERVER_PID=$!
# The server's workers are its child processes: stop them too.
trap 'pkill -P "$SERVER_PID" 2>/dev/null; kill "$SERVER_PID" 2>/dev/null || true' EXIT
until curl -sf -o /dev/null "$WP_BASE_URL/wp-login.php"; do
	kill -0 "$SERVER_PID" 2>/dev/null || { cat "$ROOT/test/ios/build/server.log"; echo "WordPress did not start"; exit 1; }
	sleep 1
done

# The editor page shows whether the plugin replaces core's bundles, which
# it only does when its build exists. Its first request also does the
# one-time work of a fresh site before the test's clock starts.
step "Loading the editor once"
# -b "" keeps the login cookie between redirects, in memory.
if ! EDITOR_HTML=$( curl -sSL --fail -b "" "$WP_BASE_URL/wp-admin/post-new.php" ); then
	echo "The editor did not load from $WP_BASE_URL"
	tail -40 "$ROOT/test/ios/build/server.log"
	exit 1
fi
if ! grep -q "/build/scripts/rich-text/" <<< "$EDITOR_HTML"; then
	echo "The editor loaded without this checkout's build. Run npm run build first."
	exit 1
fi

step "Waiting for the simulator"
xcrun simctl bootstatus "$UDID" -b
# A fresh simulator covers the keyboard with the slide to type tutorial
# the first time it shows, which takes the test's taps. Mark it as seen,
# like Chromium's iOS test runner does.
xcrun simctl spawn "$UDID" defaults write com.apple.keyboard.preferences DidShowContinuousPathIntroduction -bool true
# The first suggestions a fresh simulator's keyboard computes, e.g. for a
# double tapped word, block the app for up to 24 seconds, and the edit
# menu for the selection then never shows. Turn suggestions off where the
# keyboard reads them: the iOS 26 keyboard ignores com.apple.Preferences.
for KEY in KeyboardPrediction KeyboardAutocorrection KeyboardCheckSpelling; do
	xcrun simctl spawn "$UDID" defaults write com.apple.keyboard.preferences "$KEY" -bool false
	if [ "$( xcrun simctl spawn "$UDID" defaults read com.apple.keyboard.preferences "$KEY" )" != 0 ]; then
		echo "Could not turn off $KEY in the simulator"
		exit 1
	fi
done
# On a virtual Mac, like a CI runner, the push service gets no
# certificate and retries many times a second, logging each try. That
# takes a CPU core, and the keyboard then takes over 20 seconds to start:
# keys tapped meanwhile type late. The tests use no push, so stop it,
# unless an earlier run on this simulator already did.
APSD=user/foreground/com.apple.apsd
if xcrun simctl spawn "$UDID" launchctl print "$APSD" > /dev/null 2>&1; then
	xcrun simctl spawn "$UDID" launchctl bootout "$APSD"
fi

step "Generating the Xcode project"
( cd test/ios && xcodegen generate --quiet )
step "Building and running the tests"
rm -rf test/ios/build/results.xcresult
STATUS=0
TEST_RUNNER_WP_BASE_URL="$WP_BASE_URL" xcodebuild test \
	-project test/ios/GutenbergIOS.xcodeproj \
	-scheme SafariTests \
	-destination "id=${UDID}" \
	-derivedDataPath test/ios/build \
	-resultBundlePath test/ios/build/results.xcresult \
	"$@" || STATUS=$?
exit "$STATUS"
