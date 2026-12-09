import { Stack, Text } from '@wordpress/ui';

/**
 * Plain `<kbd>` elements with no styles of their own. The story loads the
 * wp-admin stylesheets, so they render as they do on an admin screen.
 */
export function KeyboardShortcutWpAdmin() {
	return (
		<Stack direction="column" gap="sm">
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
