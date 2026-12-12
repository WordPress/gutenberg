import { redo, undo } from '@wordpress/icons';
import {
	ariaKeyShortcut,
	displayShortcut,
	shortcutAriaLabel,
} from '@wordpress/keycodes';
import type { WPKeyboardShortcut } from '@wordpress/keycodes';
import { IconButton, Stack } from '@wordpress/ui';

/**
 * Builds the `shortcut` prop that `@wordpress/ui` components accept. The
 * `@wordpress/keycodes` helpers pick the right symbols for the platform.
 */
function getShortcut(
	modifier: keyof typeof displayShortcut,
	character: string
): WPKeyboardShortcut {
	return {
		displayShortcut: displayShortcut[ modifier ]( character ),
		ariaKeyShortcut: ariaKeyShortcut[ modifier ]( character ),
		label: shortcutAriaLabel[ modifier ]( character ),
	};
}

export function KeyboardShortcutIconButton() {
	return (
		<Stack direction="row" gap="xs">
			<IconButton
				icon={ undo }
				label="Undo"
				variant="minimal"
				tone="neutral"
				shortcut={ getShortcut( 'primary', 'z' ) }
			/>
			<IconButton
				icon={ redo }
				label="Redo"
				variant="minimal"
				tone="neutral"
				shortcut={ getShortcut( 'primaryShift', 'z' ) }
			/>
		</Stack>
	);
}
