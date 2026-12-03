let previousMessage = '';

/**
 * Check whether the text between angle brackets is an HTML tag or comment.
 *
 * @param content The text between `<` and `>`.
 *
 * @return Whether the text is markup.
 */
function isMarkup( content: string ): boolean {
	if ( content.startsWith( '!' ) ) {
		return true;
	}

	const tagName = content.match( /^\/?([a-z][a-z0-9-]*)(?:[\s/]|$)/i )?.[ 1 ];

	return (
		!! tagName &&
		! ( document.createElement( tagName ) instanceof HTMLUnknownElement )
	);
}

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
	 * Only HTML elements and comments are stripped. Other text in angle
	 * brackets, such as the `<draft>` in a filename, is part of the message.
	 */
	message = message.replace( /<([^<>]+)>/g, ( match, content: string ) =>
		isMarkup( content ) ? ' ' : match
	);

	/*
	 * Safari + VoiceOver don't announce repeated, identical strings. We use
	 * a `no-break space` to force them to think identical strings are different.
	 */
	if ( previousMessage === message ) {
		message += '\u00A0';
	}

	previousMessage = message;

	return message;
}
