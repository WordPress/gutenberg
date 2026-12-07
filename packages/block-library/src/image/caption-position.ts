import type { BlockStyle } from '@wordpress/block-editor';
import { isValidImageCaptionPosition } from '../utils/image-caption-position';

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
	fitWidth: boolean
) {
	if ( ! isValidImageCaptionPosition( position ) ) {
		return undefined;
	}

	// Keep these declarations in sync with block_core_image_render_caption_position().
	return {
		'--wp--image-caption-position': position,
		...( position === 'overlay' && {
			position: 'relative' as const,
			...( fitWidth && { width: 'fit-content' } ),
		} ),
	};
}

export function getImageCaptionViewportCSS(
	selector: string,
	style: BlockStyle | undefined,
	mediaQueries: Record< string, string >,
	basePosition: unknown,
	fitWidth: boolean
) {
	let css = '';
	const hasInlineWidth = fitWidth && basePosition === 'overlay';

	for ( const [ viewport, mediaQuery ] of Object.entries( mediaQueries ) ) {
		const { captionPosition } = getImageCaptionViewportStyle(
			style,
			viewport
		);
		const declarations = getImageCaptionPositionStyles(
			captionPosition,
			fitWidth
		);
		if ( ! declarations ) {
			continue;
		}
		const caption = declarations[ '--wp--image-caption-position' ];
		const positionCSS = declarations.position
			? `position:${ declarations.position };`
			: '';
		const width = declarations.width ?? ( hasInlineWidth ? 'auto' : '' );
		const widthCSS = width ? `width:${ width } !important;` : '';
		css += `${ mediaQuery }{${ selector }{--wp--image-caption-position:${ caption } !important;${ positionCSS }${ widthCSS }}}`;
	}

	return css;
}
