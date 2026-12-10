import { useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import type { BlockStyle, BlockStyleState } from '@wordpress/block-editor';
import {
	getStateDimensions,
	getStyleStateKey,
	setStateDimensions,
} from '../../utils/style-state';
import { isExplicitAspectRatio } from '../shared';

// Style attributes are not validated against a schema.
const toAspectRatio = ( value: unknown ) =>
	typeof value === 'string' ? value : undefined;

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
 * @return The active minimum height and whether an aspect ratio applies.
 */
export function getActiveMinHeightStyle(
	style: BlockStyle | undefined,
	selectedState: BlockStyleState | undefined
) {
	const stateDimensions = getStateDimensions( style, selectedState );
	const isDefaultState =
		getStyleStateKey( selectedState ) === 'default:default';

	const stateAspectRatio = toAspectRatio( stateDimensions.aspectRatio );

	if ( ! isDefaultState && isExplicitAspectRatio( stateAspectRatio ) ) {
		return { minHeight: undefined, hasAspectRatio: true };
	}

	if ( ! isDefaultState && stateDimensions.minHeight ) {
		return {
			minHeight: stateDimensions.minHeight as string,
			hasAspectRatio: false,
		};
	}

	const defaults = getStateDimensions( style, undefined );
	const hasDefaultAspectRatio = isExplicitAspectRatio(
		toAspectRatio( defaults.aspectRatio )
	);

	// An `auto` state aspect ratio overrides the default aspect ratio without
	// applying a ratio of its own.
	if ( ! isDefaultState && stateAspectRatio ) {
		return {
			minHeight: hasDefaultAspectRatio
				? undefined
				: ( defaults.minHeight as string | undefined ),
			hasAspectRatio: false,
		};
	}

	return {
		minHeight: defaults.minHeight as string | undefined,
		hasAspectRatio: hasDefaultAspectRatio,
	};
}

/**
 * Returns the minimum height that applies to the selected style state of a
 * Cover block, and a setter that saves a minimum height to that state.
 *
 * @param clientId      Block client ID.
 * @param style         Block style attribute.
 * @param setAttributes Block attribute setter.
 * @return The active minimum height values and the setter.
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

	const setMinHeight = ( minHeight: string | undefined ) =>
		setAttributes( {
			style: setStateDimensions( style, selectedStyleState, {
				minHeight,
			} ),
		} );

	return {
		...getActiveMinHeightStyle( style, selectedStyleState ),
		setMinHeight,
	};
}
