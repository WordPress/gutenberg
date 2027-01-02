import type { ComponentProps } from 'react';
import { __ } from '@wordpress/i18n';
import { useSelect, useDispatch } from '@wordpress/data';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import {
	ariaKeyShortcut,
	displayShortcut,
	shortcutAriaLabel,
} from '@wordpress/keycodes';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import {
	EDITOR_INTENT_EDIT,
	EDITOR_INTENT_SUGGEST,
} from '../../store/constants';
import type { EditorIntent } from '../../store/constants';
import PostTypeSupportCheck from '../post-type-support-check';

type KeyboardShortcut = NonNullable<
	ComponentProps< typeof Menu.RadioItem >[ 'shortcut' ]
>;

/*
 * Builds the `Menu` shortcut shape for a `secondary` modifier combination.
 * The `getKeyboardShortcut` selector would need the shortcut registered
 * first, which these module-level constants cannot wait for.
 */
function intentShortcut( character: string ): KeyboardShortcut {
	return {
		ariaKeyShortcut: ariaKeyShortcut.secondary( character ),
		displayShortcut: displayShortcut.secondary( character ),
		label: shortcutAriaLabel.secondary( character ),
	};
}

/**
 * The intent choices offered in the Options menu and the header dropdown.
 *
 * Keep in sync with the other places that name each intent:
 *   - `./dropdown.tsx`: label and icon of the header button.
 *   - `../global-keyboard-shortcuts/register-shortcuts.tsx`: the key binding.
 *   - `../global-keyboard-shortcuts/index.ts`: the binding's handler.
 */
const INTENTS: Array< {
	value: EditorIntent;
	label: string;
	info: string;
	shortcut: KeyboardShortcut;
} > = [
	{
		value: EDITOR_INTENT_EDIT,
		label: __( 'Editing' ),
		info: __( 'Edit content directly.' ),
		shortcut: intentShortcut( 'z' ),
	},
	{
		value: EDITOR_INTENT_SUGGEST,
		label: __( 'Suggesting' ),
		info: __( 'Propose changes the author can accept or reject.' ),
		shortcut: intentShortcut( 'x' ),
	},
];

/**
 * The intent choices as a labelled radio group, for use inside a `Menu.Popup`.
 *
 * @param props
 * @param props.closeOnClick Whether choosing an intent closes the menu.
 */
export function IntentRadioGroup( {
	closeOnClick = false,
}: {
	closeOnClick?: boolean;
} ) {
	// The intent API is private while Suggestion mode is experimental.
	const { intent, isRichEditingEnabled } = useSelect(
		( select ) => ( {
			intent: unlock( select( editorStore ) ).getEditorIntent(),
			isRichEditingEnabled:
				select( editorStore ).getEditorSettings().richEditingEnabled,
		} ),
		[]
	);
	const { setEditorIntent } = unlock( useDispatch( editorStore ) );

	/*
	 * Two adjustments per choice.
	 *
	 * The active choice hides its shortcut. The menu renders the selection as
	 * a checked radio with the label; a key hint next to it reads as "press
	 * this to get where you already are". `ModeSwitcher` drops the shortcut
	 * from the selected mode for the same reason.
	 *
	 * Suggesting is visual-only - a suggestion is an inline marker in block
	 * content, which the code editor cannot render - so it is unavailable to
	 * a user who turned the visual editor off. `setEditorIntent` refuses it
	 * either way; offering it disabled, with the setting to change, beats a
	 * choice that looks live and then declines.
	 */
	const choices = INTENTS.map( ( choice ) => {
		const disabled =
			choice.value === EDITOR_INTENT_SUGGEST && ! isRichEditingEnabled;

		return {
			...choice,
			shortcut: choice.value === intent ? undefined : choice.shortcut,
			disabled,
			info: disabled
				? __(
						'You can enable the visual editor in your profile settings.'
					)
				: choice.info,
		};
	} );

	return (
		<Menu.RadioGroup
			value={ intent }
			onValueChange={ ( value ) => setEditorIntent( value ) }
		>
			<Menu.GroupLabel>{ __( 'Mode' ) }</Menu.GroupLabel>
			{ choices.map( ( choice ) => (
				<Menu.RadioItem
					key={ choice.value }
					value={ choice.value }
					disabled={ choice.disabled }
					shortcut={ choice.shortcut }
					closeOnClick={ closeOnClick }
				>
					<Menu.ItemLabel>{ choice.label }</Menu.ItemLabel>
					<Menu.ItemDescription>{ choice.info }</Menu.ItemDescription>
				</Menu.RadioItem>
			) ) }
		</Menu.RadioGroup>
	);
}

/**
 * Editor intent switcher. Lets the user pick between direct editing and
 * suggesting changes. Only rendered for post types that declare the
 * `editor.notes` support.
 */
function IntentSwitcher() {
	return (
		<PostTypeSupportCheck supportKeys="editor.notes">
			<IntentRadioGroup />
			<Menu.Separator />
		</PostTypeSupportCheck>
	);
}

export default IntentSwitcher;
