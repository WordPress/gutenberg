import { Fragment } from '@wordpress/element';
import { displayShortcutList, shortcutAriaLabel } from '@wordpress/keycodes';
import type { WPKeycodeModifier } from '@wordpress/keycodes';
import { VisuallyHidden } from '@wordpress/ui';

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

/**
 * @param props                Component props.
 * @param props.keyCombination Shortcut to display.
 * @param props.ariaLabel      Custom readable shortcut label.
 */
function KeyCombination( {
	keyCombination,
	ariaLabel,
}: {
	keyCombination: ShortcutKeyCombination;
	ariaLabel?: string;
} ) {
	const { character, modifier } = keyCombination;
	const normalizedModifier = modifier ?? 'undefined';
	const keys = displayShortcutList[ normalizedModifier ]( character );

	return (
		<kbd
			className="editor-keyboard-shortcut-help-modal__shortcut-key-combination"
			dir="ltr"
		>
			<VisuallyHidden render={ <span /> }>
				{ ariaLabel ||
					shortcutAriaLabel[ normalizedModifier ]( character ) }
			</VisuallyHidden>
			<span aria-hidden="true">
				{ keys.map( ( key, index ) =>
					key === '+' && index < keys.length - 1 ? (
						<Fragment key={ index }>{ key }</Fragment>
					) : (
						<kbd
							key={ index }
							className="editor-keyboard-shortcut-help-modal__shortcut-key"
						>
							{ key }
						</kbd>
					)
				) }
			</span>
		</kbd>
	);
}

/**
 * @param props                Component props.
 * @param props.description    Description of the shortcut action.
 * @param props.keyCombination Primary shortcut.
 * @param props.aliases        Alternative shortcuts.
 * @param props.ariaLabel      Custom readable shortcut label.
 */
function Shortcut( {
	description,
	keyCombination,
	aliases = [],
	ariaLabel,
}: ShortcutProps ) {
	return (
		<>
			<div className="editor-keyboard-shortcut-help-modal__shortcut-description">
				{ description }
			</div>
			<div className="editor-keyboard-shortcut-help-modal__shortcut-term">
				<KeyCombination
					keyCombination={ keyCombination }
					ariaLabel={ ariaLabel }
				/>
				{ aliases.map( ( alias, index ) => (
					<KeyCombination
						keyCombination={ alias }
						ariaLabel={ ariaLabel }
						key={ index }
					/>
				) ) }
			</div>
		</>
	);
}

export default Shortcut;
