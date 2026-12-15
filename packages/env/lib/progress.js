'use strict';
const { styleText } = require( 'node:util' );

const PROGRESS_INTERVAL = 500;

function createProgress( stream = process.stderr ) {
	const interactive =
		stream.isTTY &&
		process.env.TERM !== 'dumb' &&
		! ( 'CI' in process.env );
	const unicode =
		process.platform !== 'win32' ||
		process.env.CI ||
		process.env.TERM === 'xterm-256color';
	let active = false;
	let text = '';
	let lastText = '';
	let lastTime = -Infinity;
	let pendingUpdate;

	function writeProgress() {
		// Lifecycle updates include accumulated command output below the status.
		const status = text.split( '\n', 1 )[ 0 ];
		if ( ! status || status === lastText ) {
			return;
		}

		const now = Date.now();
		const delay = PROGRESS_INTERVAL - ( now - lastTime );
		if ( delay > 0 ) {
			pendingUpdate ??= setTimeout( () => {
				pendingUpdate = undefined;
				writeProgress();
			}, delay ).unref();
			return;
		}

		clearTimeout( pendingUpdate );
		pendingUpdate = undefined;
		stream.write( `- ${ status }\n` );
		lastText = status;
		lastTime = now;
	}

	const progress = {
		prefixText: '',
		get text() {
			return text;
		},
		set text( value ) {
			text = value;
			if ( active ) {
				writeProgress();
			}
		},
		start() {
			if ( interactive && ! active ) {
				active = true;
				writeProgress();
			} else if ( ! interactive && text ) {
				stream.write( `- ${ text }\n` );
			}
		},
		stop() {
			active = false;
			clearTimeout( pendingUpdate );
			pendingUpdate = undefined;
		},
		succeed( message ) {
			persist( 'green', unicode ? '✔' : '√', message );
		},
		fail( message ) {
			persist( 'red', unicode ? '✖' : '×', message );
		},
		warn( message ) {
			persist( 'yellow', unicode ? '⚠' : '‼', message );
		},
		info( message ) {
			persist( 'blue', unicode ? 'ℹ' : 'i', message );
		},
	};

	function persist( color, symbol, message ) {
		progress.stop();
		const prefix = progress.prefixText ? `${ progress.prefixText } ` : '';
		stream.write(
			`${ prefix }${ styleText( color, symbol, { stream } ) } ${ message || text }\n`
		);
	}

	return progress;
}

module.exports = createProgress;
