import type { WPKeycodeModifier } from '@wordpress/keycodes';

export interface ShortcutKeyCombination {
	character: string;
	modifier?: WPKeycodeModifier | null;
}

export interface ShortcutProps {
	description?: string | null;
	keyCombination: ShortcutKeyCombination;
	aliases?: ShortcutKeyCombination[];
	ariaLabel?: string;
}
