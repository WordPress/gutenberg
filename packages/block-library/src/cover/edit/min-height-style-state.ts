import { useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import type { BlockStyle, BlockStyleState } from '@wordpress/block-editor';
import {
	getStateDimensions,
	getStyleStateKey,
	setStateDimensions,
} from '../../utils/style-state';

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

/**
 * Returns the minimum height that applies to the selected style state of a
 * Cover block, and a setter that saves a minimum height to that state.
 *
 * @param clientId      Block client ID.
 * @param style         Block style attribute.
 * @param setAttributes Block attribute setter.
 * @return The active minimum height values, the key of the selected state,
 *         and the setter.
 */
export function useCoverMinHeight(
	clientId: string,
	style: BlockStyle | undefined,
	setAttributes: ( attributes: { style?: BlockStyle } ) => void
) {
	const selectedStyleState = useSelect(
		( select ) =>
			select( blockEditorStore ).getSelectedBlockStyleState( clientId ),
		[ clientId ]
	);

	/**
	 * Saves a minimum height to the selected style state.
	 *
	 * @param minHeight        Next minimum height, or `undefined` to remove it.
	 * @param resetAspectRatio Whether to also remove the aspect ratio of the
	 *                         selected state.
	 */
	const setMinHeight = (
		minHeight: string | undefined,
		resetAspectRatio = false
	) =>
		setAttributes( {
			style: setStateDimensions( style, selectedStyleState, {
				minHeight,
				...( resetAspectRatio && { aspectRatio: undefined } ),
			} ),
		} );

	return {
		...getActiveMinHeightStyle( style, selectedStyleState ),
		stateKey: getStyleStateKey( selectedStyleState ),
		setMinHeight,
	};
}
