import type { StyledBlockAttributes } from '../utils/types';

export interface DetailsAttributes extends StyledBlockAttributes {
	/**
	 * Whether to show the content by default.
	 */
	showContent: boolean;

	/**
	 * Summary text for the details element.
	 */
	summary?: string;

	/**
	 * Name attribute for grouping details elements.
	 */
	name?: string;

	/**
	 * Placeholder text for the summary.
	 */
	placeholder?: string;
}
