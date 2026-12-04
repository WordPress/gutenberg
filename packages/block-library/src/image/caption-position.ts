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

export function getImageCaptionViewportStyles(
	style: BlockStyle | undefined,
	mediaQueries: Record< string, string >
) {
	const classes: string[] = [];
	let css = '';

	for ( const [ viewport, mediaQuery ] of Object.entries( mediaQueries ) ) {
		const { captionPosition } = getImageCaptionViewportStyle(
			style,
			viewport
		);
		if ( ! isValidImageCaptionPosition( captionPosition ) ) {
			continue;
		}
		const name = viewport.slice( 1 );
		classes.push(
			`wp-block-image--caption-${ name }-${ captionPosition }`
		);
		css += `${ mediaQuery }{:root{--wp--image-caption-viewport:${ name };}}`;
	}

	return { classes, css };
}
