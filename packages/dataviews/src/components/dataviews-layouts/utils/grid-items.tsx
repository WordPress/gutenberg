import type { ComponentPropsWithoutRef } from 'react';
import { forwardRef } from '@wordpress/element';
import { cx } from '../../../utils/class-names';

export const GridItems = forwardRef<
	HTMLDivElement,
	{
		className?: string;
		previewSize: number | undefined;
	} & ComponentPropsWithoutRef< 'div' >
>( ( { className, previewSize, style, ...props }, ref ) => {
	return (
		<div
			ref={ ref }
			className={ cx( 'dataviews-view-grid-items', className ) }
			style={ {
				gridTemplateColumns:
					previewSize &&
					`repeat(auto-fill, minmax(${ previewSize }px, 1fr))`,
				...style,
			} }
			{ ...props }
		/>
	);
} );
