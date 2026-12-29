import { useBlockProps, getSpacingPresetCssVar } from '@wordpress/block-editor';
import type { BlockSaveProps } from '@wordpress/blocks';
import type { SpacerAttributes } from './types';

export default function save( {
	attributes,
}: BlockSaveProps< SpacerAttributes > ) {
	const { height, width, style } = attributes;
	const { layout: { selfStretch } = {} } =
		( style as { layout?: { selfStretch?: string } } | undefined ) || {};
	// If selfStretch is set to 'fill' or 'fit', don't set default height.
	const finalHeight =
		selfStretch === 'fill' || selfStretch === 'fit' ? undefined : height;
	return (
		<div
			{ ...useBlockProps.save( {
				style: {
					height: getSpacingPresetCssVar( finalHeight ),
					width: getSpacingPresetCssVar( width ),
				},
				'aria-hidden': true,
			} ) }
		/>
	);
}
