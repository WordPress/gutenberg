import { VisuallyHidden } from '@wordpress/ui';
import type { AccessibleDescriptionProps } from '../types';

export default function AccessibleDescription( {
	id,
	children,
}: AccessibleDescriptionProps ) {
	return (
		<VisuallyHidden>
			<div id={ id } className="wp-block-navigation__description">
				{ children }
			</div>
		</VisuallyHidden>
	);
}
