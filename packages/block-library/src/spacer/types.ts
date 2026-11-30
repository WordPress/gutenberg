import type { StyledBlockAttributes } from '../utils/types';

export interface SpacerAttributes extends StyledBlockAttributes {
	/**
	 * Height of the spacer block.
	 */
	height: string;

	/**
	 * Width of the spacer block when in a horizontal container.
	 */
	width?: string;
}
