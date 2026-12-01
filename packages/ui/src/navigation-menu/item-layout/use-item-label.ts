import { useId } from '@wordpress/element';
import type { AriaAttributes, ReactNode } from 'react';
import { hasContent } from './has-content';

// Names an item by its label alone, so the prefix and suffix are not read as
// part of its name. An explicit `aria-label` or `aria-labelledby` still wins.
// The suffix, such as a count, describes the item instead, so it is still
// announced, after any description the consumer passes.
export function useItemLabel( {
	'aria-describedby': ariaDescribedBy,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledBy,
	suffix,
}: Pick<
	AriaAttributes,
	'aria-describedby' | 'aria-label' | 'aria-labelledby'
> & { suffix?: ReactNode } ) {
	const labelId = useId();
	const suffixId = useId();
	const describedBy = [ ariaDescribedBy, hasContent( suffix ) && suffixId ]
		.filter( Boolean )
		.join( ' ' );

	return {
		labelId,
		suffixId,
		itemAriaProps: {
			'aria-describedby': describedBy || undefined,
			'aria-label': ariaLabel,
			'aria-labelledby':
				ariaLabel || ariaLabelledBy ? ariaLabelledBy : labelId,
		},
	};
}
