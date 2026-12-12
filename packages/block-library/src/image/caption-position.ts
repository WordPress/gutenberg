import { getStyleForState } from '@wordpress/block-editor';
import { isValidImageCaptionPosition } from '../utils/image-caption-position';
import { getStateDimensions } from '../utils/style-state';
import type { ImageAttributes } from './types';

function getPixelSize( dimension: unknown ) {
	const value =
		typeof dimension === 'number' ? `${ dimension }px` : dimension;
	return typeof value === 'string' && /^(?:\d*\.)?\d+px$/.test( value )
		? value
		: undefined;
}

export function getImageCaptionPositionStyles(
	{
		captionPosition: position,
		width,
		height,
		sizeSlug,
	}: {
		captionPosition?: unknown;
		width?: unknown;
		height?: unknown;
		sizeSlug?: string;
	},
	sizeCaption: boolean
) {
	if ( ! isValidImageCaptionPosition( position ) ) {
		return undefined;
	}

	// Keep these declarations in sync with block_core_image_render_caption_position().
	const captionWidth =
		sizeCaption && position === 'overlay'
			? getPixelSize( width )
			: undefined;
	const usesResolutionWidth =
		typeof sizeSlug === 'string' &&
		sizeSlug !== '' &&
		( width === undefined ||
			width === null ||
			width === '' ||
			width === 'auto' );
	return {
		'--wp--image-caption-position': position,
		...( position === 'overlay' && {
			position: 'relative' as const,
			...( captionWidth && {
				'--wp--image-caption-width': captionWidth,
			} ),
			...( sizeCaption &&
				! captionWidth &&
				( getPixelSize( height ) || usesResolutionWidth ) && {
					'--wp--image-caption-display': 'grid',
				} ),
		} ),
	};
}

export function getImageCaptionViewportCSS(
	selector: string,
	attributes: Pick<
		ImageAttributes,
		'width' | 'height' | 'sizeSlug' | 'style' | 'captionPosition'
	>,
	mediaQueries: Record< string, string >,
	canSizeCaption: boolean
) {
	const { width, height, sizeSlug, style, captionPosition } = attributes;
	let css = '';
	const defaults = {
		'--wp--image-caption-width': 'initial',
		'--wp--image-caption-display': 'initial',
	};
	const base: Record< string, string > = {
		...defaults,
		...getImageCaptionPositionStyles( attributes, canSizeCaption ),
	};

	for ( const [ viewport, mediaQuery ] of Object.entries( mediaQueries ) ) {
		const viewportPosition = getStyleForState( style, {
			viewport,
		} )?.captionPosition;
		const dimensions = getStateDimensions( style, { viewport } );
		const declarations = getImageCaptionPositionStyles(
			{
				captionPosition: isValidImageCaptionPosition( viewportPosition )
					? viewportPosition
					: captionPosition,
				width: dimensions.width ?? width,
				height: dimensions.height ?? height,
				sizeSlug,
			},
			canSizeCaption
		);
		const overrides = Object.entries( { ...defaults, ...declarations } )
			.filter( ( [ property, value ] ) => value !== base[ property ] )
			.map(
				( [ property, value ] ) =>
					`${ property }:${ value }${ property === 'position' ? '' : ' !important' };`
			)
			.join( '' );
		if ( overrides ) {
			css += `${ mediaQuery }{${ selector }{${ overrides }}}`;
		}
	}

	return css;
}
