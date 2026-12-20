// A string or a `RichTextData` instance.
type Stringable = { toString: () => string };

/**
 * Removes the newlines that come from the HTML source of rich text.
 *
 * A paragraph displays them as spaces, but keeps them in its original HTML. A
 * block that preserves white space would save and show each one as a new line.
 *
 * @param content Rich text content that ignores white space.
 * @return The content as an HTML string without source newlines.
 */
export function normalizeSourceNewlines(
	content?: Stringable
): string | undefined {
	return (
		content
			?.toString()
			// A newline after a line break would add a blank line.
			.replace( /(<br[^>]*>)[ \t]*(?:\r?\n[ \t]*)+/gi, '$1' )
			// Any other newline is a space. Tags are matched so that their
			// attribute values stay as they are.
			.replace(
				/(<(?:[^<>"']|"[^"]*"|'[^']*')*>)|[ \t]*(?:\r?\n[ \t]*)+/g,
				( match, tag ) => tag ?? ' '
			)
	);
}
