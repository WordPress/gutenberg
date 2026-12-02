/**
 * Names the global element a block renders by something that outlives the
 * page load, since a client ID is made afresh each time the page is parsed:
 * `wp_template_part/{theme}//{slug}` for a template part, `wp_block/{id}` for
 * a synced pattern.
 *
 * @param name              The block's name.
 * @param attributes        The block's attributes.
 * @param currentStylesheet The active theme, for parts that omit their own.
 * @return The name, or nothing for any other block.
 */
export function getSectionKey(
	name: string | null | undefined,
	attributes: Record< string, unknown > | null | undefined,
	currentStylesheet?: string
): string | undefined {
	const { slug, theme, ref } = ( attributes ?? {} ) as {
		slug?: string;
		theme?: string;
		ref?: number | string;
	};
	if ( name === 'core/template-part' && slug ) {
		const partTheme = theme || currentStylesheet;
		return partTheme
			? `wp_template_part/${ partTheme }//${ slug }`
			: undefined;
	}
	if ( name === 'core/block' && ref ) {
		return `wp_block/${ ref }`;
	}
	return undefined;
}
