import type { WPKeycodeModifier } from '@wordpress/keycodes';

export interface ShortcutKeyCombination {
	/**
	 * Shortcut key.
	 */
	character: string;
	/**
	 * Optional shortcut modifier.
	 */
	modifier?: WPKeycodeModifier | null;
}

export interface KeyCombinationProps {
	keyCombination: ShortcutKeyCombination;
	ariaLabel?: string;
}

export interface ShortcutProps {
	description: string | null;
	keyCombination: ShortcutKeyCombination;
	aliases?: ShortcutKeyCombination[];
	ariaLabel?: string;
}

export interface DynamicShortcutProps {
	name: string;
}

/**
 * A shortcut in a list: the name of a registered shortcut, or the props of a
 * shortcut that is not registered.
 */
export type ShortcutItem = string | ShortcutProps;

export interface ShortcutListProps {
	shortcuts: ShortcutItem[];
}

export interface ShortcutSectionProps extends ShortcutListProps {
	title?: string;
	className?: string;
}

export interface ShortcutCategorySectionProps {
	title: string;
	categoryName: string;
	additionalShortcuts?: ShortcutItem[];
}

export interface KeyboardShortcutHelpModalProps {
	isModalActive: boolean;
	toggleModal: () => void;
}
