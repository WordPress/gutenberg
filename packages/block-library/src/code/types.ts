import type { StyledBlockAttributes } from '../utils/types';

export interface CodeAttributes extends StyledBlockAttributes {
	/**
	 * Content of the code block.
	 */
	content?: string;
}
