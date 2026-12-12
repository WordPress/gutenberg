import { __, sprintf } from '@wordpress/i18n';
import AccessibleDescription from './accessible-description';
import type { AccessibleMenuDescriptionProps } from '../types';

export default function AccessibleMenuDescription( {
	id,
	menuTitle,
	isReadOnly = false,
}: AccessibleMenuDescriptionProps ) {
	const description = isReadOnly
		? sprintf(
				/* translators: %s: Title of a Navigation Menu post. */
				__(
					`Navigation Menu: "%s". You can view this Menu, but you do not have permission to edit it.`
				),
				menuTitle ?? ''
			)
		: sprintf(
				/* translators: %s: Title of a Navigation Menu post. */
				__( `Navigation Menu: "%s"` ),
				menuTitle ?? ''
			);

	return (
		<AccessibleDescription id={ id }>{ description }</AccessibleDescription>
	);
}
