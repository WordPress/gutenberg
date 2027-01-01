// A tag, with quoted attribute values kept whole, or a run of white space that
// contains at least one newline.
const TAG_OR_NEWLINES =
	/(<(?:[^<>"']|"[^"]*"|'[^']*')*>)|[ \t]*(?:\r?\n[ \t]*)+/g;
const LINE_BREAK_TAG = /^<br[\s/>]/i;

/**
 * Removes the newlines that rich text keeps from its HTML source.
 *
 * A paragraph shows such a newline as a space but keeps it in its original
 * HTML. A block that preserves white space (Verse, Preformatted, Code) would
 * show and save each one as a line break. A newline right after a `<br>` is
 * dropped, since the `<br>` already breaks the line, and any other newline
 * becomes one space. Attribute values are left as they are.
 *
 * @param content Rich text content, as an HTML string or rich text data.
 * @return The content unchanged when it has no source newlines, otherwise the
 *         HTML string without them.
 */
export function normalizeSourceNewlines< T >( content: T ): T | string {
	if ( content === undefined || content === null ) {
		return content;
	}
	const html = String( content );
	let lineBreakEnd = -1;
	const normalized = html.replace(
		TAG_OR_NEWLINES,
		( match: string, tag: string | undefined, offset: number ) => {
			if ( tag ) {
				if ( LINE_BREAK_TAG.test( tag ) ) {
					lineBreakEnd = offset + match.length;
				}
				return tag;
			}
			return offset === lineBreakEnd ? '' : ' ';
		}
	);
	return normalized === html ? content : normalized;
}
