import type { BlockEditProps } from '@wordpress/blocks';
import type { StyledBlockAttributes } from '../utils/types';

export interface PreformattedAttributes extends StyledBlockAttributes {
	/**
	 * Content of the preformatted block.
	 */
	content?: string;
}

export interface PreformattedEditProps extends BlockEditProps< PreformattedAttributes > {
	style?: Record< string, unknown >;
}
