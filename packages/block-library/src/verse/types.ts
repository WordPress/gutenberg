import type { BlockEditProps } from '@wordpress/blocks';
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

export interface VerseEditProps extends BlockEditProps< VerseAttributes > {
	style?: Record< string, unknown >;
}
