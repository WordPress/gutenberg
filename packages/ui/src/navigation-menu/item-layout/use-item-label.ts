import { useId } from '@wordpress/element';
import type { AriaAttributes } from 'react';

// Names an item by its label alone, so the prefix and suffix are not read as
// part of its name. An explicit `aria-label` or `aria-labelledby` still wins.
export function useItemLabel( {
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledBy,
}: Pick< AriaAttributes, 'aria-label' | 'aria-labelledby' > ) {
	const labelId = useId();

	return {
		labelId,
		itemAriaProps: {
			'aria-label': ariaLabel,
			'aria-labelledby':
				ariaLabel || ariaLabelledBy ? ariaLabelledBy : labelId,
		},
	};
}
