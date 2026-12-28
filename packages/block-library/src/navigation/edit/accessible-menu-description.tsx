import { __, sprintf } from '@wordpress/i18n';
import AccessibleDescription from './accessible-description';
import type { AccessibleMenuDescriptionProps } from '../types';

export default function AccessibleMenuDescription( {
	id,
	menuTitle,
}: AccessibleMenuDescriptionProps ) {
	const description = sprintf(
		/* translators: %s: Title of a Navigation Menu post. */
		__( `Navigation Menu: "%s"` ),
		menuTitle ?? ''
	);

	return (
		<AccessibleDescription id={ id }>{ description }</AccessibleDescription>
	);
}
