import type { StyledBlockAttributes } from '../utils/types';

export interface QuoteAttributes extends StyledBlockAttributes {
	/**
	 * Quoted HTML content (legacy attribute).
	 */
	value: string;

	/**
	 * Citation text for the quote.
	 */
	citation?: string;

	/**
	 * Text alignment.
	 */
	textAlign?: string;
}
