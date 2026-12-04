import type { ComponentProps } from 'react';
import type { Button, DistributiveOmit } from '@wordpress/components';

/**
 * Props of `TableOfContents`. Other props go to the toggle button.
 */
export type TableOfContentsProps = DistributiveOmit<
	ComponentProps< typeof Button >,
	| 'ref'
	| 'onClick'
	| 'icon'
	| 'label'
	| 'tooltipPosition'
	| 'aria-expanded'
	| 'aria-haspopup'
	| 'aria-disabled'
> & {
	hasOutlineItemsDisabled?: boolean;
	repositionDropdown?: boolean;
};
