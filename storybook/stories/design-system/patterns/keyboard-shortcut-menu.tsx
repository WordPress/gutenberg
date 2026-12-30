import {
	ariaKeyShortcut,
	displayShortcut,
	shortcutAriaLabel,
} from '@wordpress/keycodes';
import type { WPKeyboardShortcut } from '@wordpress/keycodes';
import { Menu } from '@wordpress/ui';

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

export function KeyboardShortcutMenu() {
	return (
		<Menu.Root>
			<Menu.Trigger>Edit</Menu.Trigger>
			<Menu.Popup>
				<Menu.Item shortcut={ getShortcut( 'primary', 'z' ) }>
					<Menu.ItemLabel>Undo</Menu.ItemLabel>
				</Menu.Item>
				<Menu.Item shortcut={ getShortcut( 'primaryShift', 'z' ) }>
					<Menu.ItemLabel>Redo</Menu.ItemLabel>
				</Menu.Item>
				<Menu.Separator />
				<Menu.Item shortcut={ getShortcut( 'primaryShift', 'd' ) }>
					<Menu.ItemLabel>Duplicate</Menu.ItemLabel>
				</Menu.Item>
			</Menu.Popup>
		</Menu.Root>
	);
}
