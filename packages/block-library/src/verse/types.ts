import type { StyledBlockAttributes } from '../utils/types';

export interface VerseAttributes extends StyledBlockAttributes {
	/**
	 * Content of the verse block.
	 */
	content?: string;

	/**
	 * Text alignment.
	 */
	textAlign?: string;
}
