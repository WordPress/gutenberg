import {
	getStyleForState,
	setStyleForState,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import type { BlockStyle, BlockStyleState } from '@wordpress/block-editor';
import { unlock } from '../../lock-unlock';

const { cleanEmptyObject } = unlock( blockEditorPrivateApis );

type Dimensions = {
	aspectRatio?: unknown;
	height?: unknown;
	minHeight?: unknown;
};

/**
 * Returns the viewport part of the selected style state, or `undefined` when
 * the default viewport is selected.
 *
 * The canvas resizer only sets a size, so it follows the viewport and ignores
 * any pseudo state, the same as the grid resizer.
 *
 * @param selectedState Selected block style state.
 * @return Viewport style state, or `undefined` for the default viewport.
 */
function getViewportState(
	selectedState: BlockStyleState | undefined
): BlockStyleState | undefined {
	const viewport = selectedState?.viewport;
	if ( ! viewport || viewport === 'default' ) {
		return undefined;
	}
	return { viewport, pseudo: 'default' };
}

function getDimensions(
	style: BlockStyle | undefined,
	state: BlockStyleState | undefined
): Dimensions {
	// Style attributes are not validated against a schema.
	const dimensions = getStyleForState( style, state )?.dimensions;
	return dimensions && typeof dimensions === 'object'
		? ( dimensions as Dimensions )
		: {};
}

function hasValue( value: unknown ): boolean {
	return (
		( typeof value === 'string' && value.trim() !== '' ) ||
		typeof value === 'number'
	);
}

function isExplicitAspectRatio( aspectRatio: unknown ): boolean {
	return (
		hasValue( aspectRatio ) &&
		`${ aspectRatio }`.trim().toLowerCase() !== 'auto'
	);
}

/**
 * Returns the minimum height and aspect ratio the canvas renders for the
 * selected viewport.
 *
 * Each viewport's media query covers a separate range, so a viewport value
 * falls back to the default value only. A viewport aspect ratio unsets the
 * minimum height, and a viewport height or minimum height unsets the aspect
 * ratio, matching the state styles output.
 *
 * @param style         Block style attribute.
 * @param selectedState Selected block style state.
 * @return The active minimum height, whether it is inherited from the default
 *         style, and whether an aspect ratio applies.
 */
export function getActiveMinHeightStyle(
	style: BlockStyle | undefined,
	selectedState: BlockStyleState | undefined
): {
	minHeight: string | undefined;
	isMinHeightInherited: boolean;
	hasAspectRatio: boolean;
} {
	const defaultDimensions = getDimensions( style, undefined );
	const defaultMinHeight = hasValue( defaultDimensions.minHeight )
		? `${ defaultDimensions.minHeight }`
		: undefined;
	const defaultHasAspectRatio = !! defaultDimensions.aspectRatio;
	const viewportState = getViewportState( selectedState );

	if ( ! viewportState ) {
		return {
			minHeight: defaultMinHeight,
			isMinHeightInherited: false,
			hasAspectRatio: defaultHasAspectRatio,
		};
	}

	const viewportDimensions = getDimensions( style, viewportState );

	if ( isExplicitAspectRatio( viewportDimensions.aspectRatio ) ) {
		return {
			minHeight: undefined,
			isMinHeightInherited: false,
			hasAspectRatio: true,
		};
	}

	if ( hasValue( viewportDimensions.minHeight ) ) {
		return {
			minHeight: `${ viewportDimensions.minHeight }`,
			isMinHeightInherited: false,
			hasAspectRatio: false,
		};
	}

	if ( hasValue( viewportDimensions.height ) ) {
		return {
			minHeight: defaultMinHeight,
			isMinHeightInherited: defaultMinHeight !== undefined,
			hasAspectRatio: false,
		};
	}

	return {
		minHeight: defaultMinHeight,
		isMinHeightInherited: defaultMinHeight !== undefined,
		hasAspectRatio: defaultHasAspectRatio,
	};
}

/**
 * Returns the block style with the minimum height set for the selected
 * viewport, or for the default style when no viewport is selected.
 *
 * @param style            Block style attribute.
 * @param selectedState    Selected block style state.
 * @param minHeight        Next minimum height, or `undefined` to remove it.
 * @param resetAspectRatio Whether to also remove the aspect ratio set for the
 *                         same viewport.
 * @return Updated block style attribute.
 */
export function setActiveMinHeight(
	style: BlockStyle | undefined,
	selectedState: BlockStyleState | undefined,
	minHeight: string | undefined,
	resetAspectRatio = false
): BlockStyle | undefined {
	const viewportState = getViewportState( selectedState );
	const stateStyle = getStyleForState( style, viewportState ) || {};

	return setStyleForState(
		style,
		viewportState,
		cleanEmptyObject( {
			...stateStyle,
			dimensions: {
				...getDimensions( style, viewportState ),
				minHeight,
				...( resetAspectRatio && { aspectRatio: undefined } ),
			},
		} )
	);
}
