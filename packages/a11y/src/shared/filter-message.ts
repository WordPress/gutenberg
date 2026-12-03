let previousMessage = '';

/*
 * Element names are checked in a document without a browsing context, so
 * creating one never runs a custom element's constructor.
 */
let inertDocument: Document | undefined;

/**
 * Check whether the text between angle brackets is an HTML tag or comment.
 *
 * @param content The text between `<` and `>`.
 *
 * @return Whether the text is markup.
 */
function isMarkup( content: string ): boolean {
	if ( /^!doctype\b/i.test( content ) ) {
		return true;
	}

	// A tag name ends at ASCII whitespace or `/`, as in the HTML parser.
	const tagName = content.match( /^\/?([a-z][^\t\n\f\r /]*)/i )?.[ 1 ];

	if ( ! tagName ) {
		return false;
	}

	inertDocument ??= document.implementation.createHTMLDocument( '' );

	try {
		return ! (
			inertDocument.createElement( tagName ) instanceof HTMLUnknownElement
		);
	} catch {
		// The name isn't a valid element name, so the text isn't a tag.
		return false;
	}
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
	 * A tag is stripped only when its name is an HTML element name, including
	 * a custom element name. Other text in angle brackets, such as the
	 * `<draft>` in a filename, is part of the message. Tag names that exist
	 * only in SVG or MathML, such as `<path>`, are kept too.
	 */
	message = message
		.replace( /<!--[\s\S]*?-->/g, ' ' )
		.replace( /<([^<>]+)>/g, ( match, content: string ) =>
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
