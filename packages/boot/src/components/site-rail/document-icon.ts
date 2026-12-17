import {
	layout,
	navigation,
	page,
	pin,
	symbol,
	symbolFilled,
} from '@wordpress/icons';

const POST_TYPE_ICONS: Record< string, React.JSX.Element > = {
	page,
	post: pin,
	wp_template: layout,
	wp_template_part: symbolFilled,
	wp_block: symbol,
	wp_navigation: navigation,
};

/**
 * Returns the icon a document is listed with, which says what kind it is.
 *
 * @param postType The document's post type.
 * @return The icon.
 */
export function getDocumentIcon( postType: string ) {
	return POST_TYPE_ICONS[ postType ] ?? page;
}
