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

export interface DeprecatedQuoteAttributes {
	value?: string;
	citation?: string;
	textAlign?: string;
	align?: string;
	className?: string;
	style?: number | Record< string, unknown >;
	[ key: string ]: unknown;
}
