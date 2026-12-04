import type { BlockStyle, BlockStyleState } from '@wordpress/block-editor';
import { getStateDimensions, getStyleStateKey } from '../../utils/style-state';

/**
 * Returns the minimum height and aspect ratio the canvas renders for the
 * selected style state.
 *
 * A state without its own values falls back to the default style. A state
 * aspect ratio unsets the minimum height, and a state minimum height unsets
 * the aspect ratio, matching the state styles output.
 *
 * @param style         Block style attribute.
 * @param selectedState Selected block style state.
 * @return The active minimum height, whether it is inherited from the default
 *         style, and whether an aspect ratio applies.
 */
export function getActiveMinHeightStyle(
	style: BlockStyle | undefined,
	selectedState: BlockStyleState | undefined
) {
	const stateDimensions = getStateDimensions( style, selectedState );
	const isDefaultState =
		getStyleStateKey( selectedState ) === 'default:default';

	if ( ! isDefaultState && stateDimensions.aspectRatio ) {
		return {
			minHeight: undefined,
			isMinHeightInherited: false,
			hasAspectRatio: true,
		};
	}

	if ( ! isDefaultState && stateDimensions.minHeight ) {
		return {
			minHeight: stateDimensions.minHeight as string,
			isMinHeightInherited: false,
			hasAspectRatio: false,
		};
	}

	const defaults = getStateDimensions( style, undefined );
	return {
		minHeight: defaults.minHeight as string | undefined,
		isMinHeightInherited: ! isDefaultState && !! defaults.minHeight,
		hasAspectRatio: !! defaults.aspectRatio,
	};
}
