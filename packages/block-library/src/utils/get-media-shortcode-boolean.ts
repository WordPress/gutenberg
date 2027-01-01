/**
 * Normalizes a named media shortcode attribute in the same way as WordPress
 * core's wp_validate_boolean(), keeping omitted values unset.
 *
 * @param value The shortcode attribute value.
 * @return The normalized boolean, or undefined if omitted.
 */
export default function getMediaShortcodeBoolean(
	value: string | undefined
): boolean | undefined {
	if ( value === undefined ) {
		return undefined;
	}
	return value !== '' && value !== '0' && value.toLowerCase() !== 'false';
}
