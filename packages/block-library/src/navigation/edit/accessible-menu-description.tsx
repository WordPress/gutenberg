import { useEntityProp } from '@wordpress/core-data';
import { __, sprintf } from '@wordpress/i18n';
import AccessibleDescription from './accessible-description';
import type { AccessibleMenuDescriptionProps } from '../types';

export default function AccessibleMenuDescription( {
	id,
}: AccessibleMenuDescriptionProps ) {
	const [ menuTitle ] = useEntityProp( 'postType', 'wp_navigation', 'title' );
	const description = sprintf(
		/* translators: %s: Title of a Navigation Menu post. */
		__( `Navigation Menu: "%s"` ),
		menuTitle as string
	);

	return (
		<AccessibleDescription id={ id }>{ description }</AccessibleDescription>
	);
}
