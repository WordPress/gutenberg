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

export function getImageCaptionPositionStyles( position: unknown ) {
	if ( ! isValidImageCaptionPosition( position ) ) {
		return undefined;
	}

	// Keep these declarations in sync with block_core_image_get_caption_position_styles().
	return {
		'--wp--image-caption-position': position,
		...( position === 'overlay' && { position: 'relative' as const } ),
	};
}

export function getImageCaptionViewportCSS(
	selector: string,
	style: BlockStyle | undefined,
	mediaQueries: Record< string, string >
) {
	let css = '';

	for ( const [ viewport, mediaQuery ] of Object.entries( mediaQueries ) ) {
		const { captionPosition } = getImageCaptionViewportStyle(
			style,
			viewport
		);
		const declarations = getImageCaptionPositionStyles( captionPosition );
		if ( ! declarations ) {
			continue;
		}
		// Only the caption setting needs to override its inline value.
		const caption = declarations[ '--wp--image-caption-position' ];
		const positionCSS = declarations.position
			? `position:${ declarations.position };`
			: '';
		css += `${ mediaQuery }{${ selector }{--wp--image-caption-position:${ caption } !important;${ positionCSS }}}`;
	}

	return css;
}
