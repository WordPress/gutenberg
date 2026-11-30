import type { StyledBlockAttributes } from '../utils/types';

export interface GroupAttributes extends StyledBlockAttributes {
	/**
	 * HTML tag name for the container element.
	 */
	tagName: string;

	/**
	 * Template locking mode for the container.
	 */
	templateLock?: 'all' | 'insert' | 'contentOnly' | false;
}
