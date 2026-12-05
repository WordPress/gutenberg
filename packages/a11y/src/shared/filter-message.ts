let previousMessage = '';

/*
 * HTML elements that never have a closing tag, so an opening tag such as
 * `<br>` is markup on its own.
 */
const VOID_ELEMENTS = new Set( [
	'area',
	'base',
	'br',
	'col',
	'embed',
	'hr',
	'img',
	'input',
	'link',
	'meta',
	'source',
	'track',
	'wbr',
] );

/*
 * Captures the closing slash, the tag name, and the rest of the tag. A tag
 * name ends at ASCII whitespace or `/`, as in the HTML parser.
 */
const TAG = /<(\/?)([a-z][^\t\n\f\r /<>]*)([^<>]*)>/gi;

/**
 * Filter the message to be announced to the screenreader.
 *
 * @param message The message to be announced.
 *
 * @return The filtered message.
 */
export default function filterMessage( message: string ): string {
	/*
	 * Strip HTML tags (if any) from the message string. Ideally, messages should
	 * be simple strings, carefully crafted for specific use with A11ySpeak.
	 * When re-using already existing strings this will ensure simple HTML to be
	 * stripped out and replaced with a space. Browsers will collapse multiple
	 * spaces natively.
	 *
	 * Comments and doctypes are removed whole. A tag is removed only when the
	 * message itself shows that it is markup: the tag is self-closing, its name
	 * has both an opening and a closing tag in the message, or it is a void
	 * element. Other text in angle brackets, such as the `<draft>` in a
	 * filename, is part of the message.
	 */
	message = message.replace( /<!--[\s\S]*?-->|<!doctype\b[^>]*>/gi, ' ' );

	const opened = new Set< string >();
	const closed = new Set< string >();

	for ( const [ , slash, name ] of message.matchAll( TAG ) ) {
		( slash ? closed : opened ).add( name.toLowerCase() );
	}

	message = message.replace(
		TAG,
		( match, slash: string, name: string, rest: string ) => {
			name = name.toLowerCase();

			const isPaired = opened.has( name ) && closed.has( name );
			const standsAlone =
				! slash &&
				( rest.endsWith( '/' ) || VOID_ELEMENTS.has( name ) );

			return isPaired || standsAlone ? ' ' : match;
		}
	);

	/*
	 * Safari + VoiceOver don't announce repeated, identical strings. We use
	 * a `no-break space` to force them to think identical strings are different.
	 */
	if ( previousMessage === message ) {
		message += ' ';
	}

	previousMessage = message;

	return message;
}
