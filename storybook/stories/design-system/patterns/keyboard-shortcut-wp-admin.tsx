import { Stack, Text } from '@wordpress/ui';
import styles from './keyboard-shortcut-wp-admin.module.css';

/**
 * Plain `<kbd>` elements with no styles of their own, drawn with a copy of
 * the `kbd` rule from wp-admin's `common.css`.
 */
export function KeyboardShortcutWpAdmin() {
	return (
		<Stack direction="column" gap="sm" className={ styles[ 'wp-admin' ] }>
			<Text render={ <p /> }>
				Single key: <kbd>Esc</kbd>
			</Text>
			<Text render={ <p /> }>
				Nested combination:{ ' ' }
				<kbd>
					<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd>
				</kbd>
			</Text>
		</Stack>
	);
}
