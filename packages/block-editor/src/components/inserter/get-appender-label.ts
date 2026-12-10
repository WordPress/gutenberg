/**
 * Returns the appender label for a default block if available.
 *
 * This function calls the block's `label` function with the 'appender'
 * context to get a custom label for the inserter button. The block should return
 * the full display label (e.g., "Add page") — consistent with how `label`
 * works in other contexts like 'list-view'. The inserter uses the result directly
 * without reformatting.
 *
 * @param defaultBlock     The default block configuration with name and attributes.
 * @param defaultBlockType The block type object containing `label`.
 * @return The full appender label, or null if not available.
 */
const MAX_APPENDER_LABEL_LENGTH = 50;

export function getAppenderLabel(
	defaultBlock:
		| { name?: string; attributes?: Record< string, unknown > }
		| false
		| null
		| undefined,
	defaultBlockType:
		| {
				name?: string;
				/** Checked at runtime to return a string, as third-party blocks may not. */
				label?: (
					attributes: Record< string, unknown >,
					options: { context: string }
				) => unknown;
				/** @deprecated Use `label` instead. */
				__experimentalLabel?: (
					attributes: Record< string, unknown >,
					options: { context: string }
				) => unknown;
		  }
		| null
		| undefined
): string | null {
	const getLabel =
		defaultBlockType?.label ?? defaultBlockType?.__experimentalLabel;

	if ( ! defaultBlock || ! defaultBlock.attributes || ! getLabel ) {
		return null;
	}

	const result = getLabel( defaultBlock.attributes, {
		context: 'appender',
	} );

	// Only use if it's a string and not too long (safety check)
	if (
		typeof result === 'string' &&
		result.length < MAX_APPENDER_LABEL_LENGTH &&
		result.length > 0
	) {
		return result;
	}

	return null;
}
