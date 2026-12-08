import type { BlockStyle } from '@wordpress/block-editor';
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

export function getImageCaptionViewportStyle(
	style: BlockStyle | undefined,
	viewport: string
): BlockStyle {
	const viewportStyle = style?.[ viewport ];
	return viewportStyle &&
		typeof viewportStyle === 'object' &&
		! Array.isArray( viewportStyle )
		? ( viewportStyle as BlockStyle )
		: {};
}

export function getImageCaptionPositionStyles(
	position: unknown,
	width: unknown,
	height: unknown,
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
	return {
		'--wp--image-caption-position': position,
		...( position === 'overlay' && {
			position: 'relative' as const,
			...( captionWidth && {
				'--wp--image-caption-width': captionWidth,
			} ),
			...( sizeCaption &&
				! captionWidth &&
				getPixelSize( height ) && {
					'--wp--image-caption-display': 'grid',
				} ),
		} ),
	};
}

export function getImageCaptionViewportCSS(
	selector: string,
	attributes: Pick<
		ImageAttributes,
		'width' | 'height' | 'style' | 'captionPosition'
	>,
	mediaQueries: Record< string, string >,
	canSizeCaption: boolean
) {
	const { width, height, style, captionPosition } = attributes;
	let css = '';
	const defaults = {
		'--wp--image-caption-width': 'initial',
		'--wp--image-caption-display': 'initial',
	};
	const base: Record< string, string > = {
		...defaults,
		...getImageCaptionPositionStyles(
			captionPosition,
			width,
			height,
			canSizeCaption
		),
	};

	for ( const [ viewport, mediaQuery ] of Object.entries( mediaQueries ) ) {
		const state = getImageCaptionViewportStyle( style, viewport );
		const dimensions = getStateDimensions( style, { viewport } );
		const declarations = getImageCaptionPositionStyles(
			isValidImageCaptionPosition( state.captionPosition )
				? state.captionPosition
				: captionPosition,
			dimensions.width ?? width,
			dimensions.height ?? height,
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
