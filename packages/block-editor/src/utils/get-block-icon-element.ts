import { isValidElement } from '@wordpress/element';
import { SVG } from '@wordpress/components';
import type { ComponentProps, ReactElement } from 'react';
import type { BlockTypeIcon } from '@wordpress/blocks';

/**
 * Returns a block icon as an SVG element, for components that only accept
 * an SVG element as their icon, such as `Notice` from `@wordpress/ui`.
 *
 * Dashicon slugs, components, and other elements can't be rendered as an SVG
 * element, so they return `undefined`.
 *
 * @param icon Block type icon.
 * @return The SVG element, or `undefined` when the icon isn't one.
 */
export function getBlockIconElement(
	icon: BlockTypeIcon | undefined
): ReactElement< ComponentProps< 'svg' > > | undefined {
	const src =
		icon && typeof icon === 'object' && 'src' in icon ? icon.src : icon;

	if ( isValidElement( src ) && ( src.type === 'svg' || src.type === SVG ) ) {
		return src as ReactElement< ComponentProps< 'svg' > >;
	}

	return undefined;
}
