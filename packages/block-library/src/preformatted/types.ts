import type { StyledBlockAttributes } from '../utils/types';

export interface PreformattedAttributes extends StyledBlockAttributes {
	/**
	 * Content of the preformatted block.
	 */
	content?: string;
}
