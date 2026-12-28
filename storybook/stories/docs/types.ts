import type { ElementType, HTMLAttributes } from 'react';

export interface InlineIconProps extends HTMLAttributes< SVGElement > {
	/**
	 * The icon component to render.
	 */
	icon: ElementType;
}
