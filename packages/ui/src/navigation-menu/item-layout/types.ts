import type { ReactNode } from 'react';

export interface ItemLayoutProps {
	/**
	 * Content rendered before the label, such as an icon.
	 */
	prefix?: ReactNode;

	/**
	 * Content rendered after the label, such as a count.
	 */
	suffix?: ReactNode;

	/**
	 * The item label.
	 */
	children?: ReactNode;
}

export interface InternalItemLayoutProps extends ItemLayoutProps {
	/**
	 * Content appended inside the label, such as a new-tab indicator.
	 */
	labelTrailing?: ReactNode;

	/**
	 * ID of the label element, which names the item.
	 */
	labelId?: string;

	/**
	 * ID of the suffix element, which describes the item.
	 */
	suffixId?: string;

	/**
	 * Final directional affordance, such as a submenu chevron.
	 */
	trailing?: ReactNode;
}

export type ItemChevronDirection = 'block-end' | 'inline-end';
