import { getSpacingPresetCssVar } from '@wordpress/block-editor';
import type { CSSProperties } from 'react';
import type { TabsAttributes } from './types';

export default function getPlacementProps( attributes: TabsAttributes ) {
	if ( attributes.tabPlacement !== 'beside' ) {
		return {};
	}

	// Flow layout renders blockGap as vertical margin; forward it as inline gap.
	const blockGap = attributes.style?.spacing?.blockGap;
	const gapValue = typeof blockGap === 'object' ? blockGap?.top : blockGap;
	const gap = getSpacingPresetCssVar( gapValue === 0 ? '0px' : gapValue );

	return {
		className: 'is-tab-placement-beside',
		style: gap ? ( { '--wp--tabs-gap': gap } as CSSProperties ) : undefined,
	};
}
