import { getSpacingPresetCssVar } from '@wordpress/block-editor';
import type { CSSProperties } from 'react';
import type { TabsAttributes } from './types';

export default function getPlacementProps( attributes: TabsAttributes ) {
	if ( attributes.tabPlacement !== 'beside' ) {
		return {};
	}

	// Flow layout applies block spacing as a vertical margin. Pass the same
	// value to the panels for use as inline spacing in the side-by-side layout.
	const blockGap = attributes.style?.spacing?.blockGap;
	const gapValue = typeof blockGap === 'object' ? blockGap?.top : blockGap;
	const gap = getSpacingPresetCssVar( gapValue === 0 ? '0px' : gapValue );

	return {
		className: 'is-tab-placement-beside',
		style: gap ? ( { '--wp--tabs-gap': gap } as CSSProperties ) : undefined,
	};
}
