import { Fragment } from '@wordpress/element';
import { displayShortcutList, shortcutAriaLabel } from '@wordpress/keycodes';
import { Stack, Text, VisuallyHidden } from '@wordpress/ui';
import styles from './keyboard-shortcut-keycaps.module.css';

/**
 * Renders a key combination as nested `<kbd>` elements: the outer element is
 * the whole input, and each inner element is one key. Screen readers get the
 * spelled-out label, such as "Command + Shift + Z", instead of the symbols.
 */
function Keycaps( {
	modifier,
	character,
	isApple,
}: {
	modifier: keyof typeof displayShortcutList;
	character: string;
	isApple?: () => boolean;
} ) {
	const keys = displayShortcutList[ modifier ]( character, isApple );

	return (
		<kbd className={ styles.combination } dir="ltr">
			<VisuallyHidden render={ <span /> }>
				{ shortcutAriaLabel[ modifier ]( character, isApple ) }
			</VisuallyHidden>
			<span aria-hidden="true" className={ styles.keys }>
				{ keys.map( ( key, index ) =>
					key === '+' && index < keys.length - 1 ? (
						<Fragment key={ index }>{ key }</Fragment>
					) : (
						<kbd key={ index } className={ styles.keycap }>
							{ key }
						</kbd>
					)
				) }
			</span>
		</kbd>
	);
}

const isMac = () => true;
const isWindows = () => false;

export function KeyboardShortcutKeycaps() {
	return (
		<Stack direction="column" gap="lg">
			<Text render={ <p /> }>
				Press <Keycaps modifier="primary" character="k" /> to open the
				command palette, or <Keycaps modifier="access" character="h" />{ ' ' }
				to see every shortcut.
			</Text>
			<dl className={ styles.list }>
				<dt>macOS</dt>
				<dd>
					<Keycaps
						modifier="primaryShift"
						character="z"
						isApple={ isMac }
					/>
				</dd>
				<dt>Windows and Linux</dt>
				<dd>
					<Keycaps
						modifier="primaryShift"
						character="z"
						isApple={ isWindows }
					/>
				</dd>
			</dl>
		</Stack>
	);
}
