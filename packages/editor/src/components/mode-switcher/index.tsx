import { __ } from '@wordpress/i18n';
import { useSelect, useDispatch } from '@wordpress/data';
import { store as keyboardShortcutsStore } from '@wordpress/keyboard-shortcuts';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import type { ComponentProps } from 'react';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

interface ModeOption {
	value: string;
	label: string;
	disabled?: boolean;
	info?: string;
	shortcut?: ComponentProps< typeof Menu.RadioItem >[ 'shortcut' ];
}

/**
 * Set of available mode options.
 */
const MODES: ModeOption[] = [
	{
		value: 'visual',
		label: __( 'Visual editor' ),
	},
	{
		value: 'text',
		label: __( 'Code editor' ),
	},
];

function ModeSwitcher() {
	const {
		shortcut,
		isRichEditingEnabled,
		isCodeEditingEnabled,
		codeEditorUnavailableReason,
		mode,
	} = useSelect(
		( select ) => ( {
			shortcut: select( keyboardShortcutsStore ).getKeyboardShortcut(
				'core/editor/toggle-mode'
			),
			isRichEditingEnabled:
				select( editorStore ).getEditorSettings().richEditingEnabled,
			isCodeEditingEnabled:
				select( editorStore ).getEditorSettings().codeEditingEnabled,
			/*
			 * Shared with the refusal in `switchEditorMode` so the disabled
			 * item and the notice say the same thing. Left on its cheap
			 * intent-only check: the pending-marker probe serializes the
			 * document, which is too expensive for a render pass, so that
			 * case is refused at dispatch with a notice instead. Private
			 * while Suggestion mode is experimental.
			 */
			codeEditorUnavailableReason: unlock(
				select( editorStore )
			).getCodeEditorUnavailableReason(),
			mode: select( editorStore ).getEditorMode(),
		} ),
		[]
	);
	const { switchEditorMode } = useDispatch( editorStore );

	let selectedMode = mode;
	if ( ! isRichEditingEnabled && mode === 'visual' ) {
		selectedMode = 'text';
	}
	if ( ! isCodeEditingEnabled && mode === 'text' ) {
		selectedMode = 'visual';
	}
	// Suggesting is a visual-only intent: see `getEditorMode`.
	if ( codeEditorUnavailableReason ) {
		selectedMode = 'visual';
	}

	const choices = MODES.map( ( choice ) => {
		if ( ! isCodeEditingEnabled && choice.value === 'text' ) {
			choice = {
				...choice,
				disabled: true,
			};
		}
		if ( codeEditorUnavailableReason && choice.value === 'text' ) {
			choice = {
				...choice,
				disabled: true,
				info: codeEditorUnavailableReason,
			};
		}
		/*
		 * An intent that forces the visual editor keeps it selectable even
		 * with rich editing turned off - disabling it alongside the code
		 * editor would leave both choices dead and the checked one
		 * unreachable. Entering Suggesting is refused in that configuration
		 * (see `setEditorIntent`), so this only covers a setting flipped
		 * mid-session.
		 */
		if (
			! isRichEditingEnabled &&
			! codeEditorUnavailableReason &&
			choice.value === 'visual'
		) {
			choice = {
				...choice,
				disabled: true,
				info: __(
					'You can enable the visual editor in your profile settings.'
				),
			};
		}
		if ( choice.value !== selectedMode && ! choice.disabled ) {
			return { ...choice, shortcut: shortcut ?? undefined };
		}
		return choice;
	} );

	return (
		<Menu.RadioGroup
			value={ selectedMode }
			onValueChange={ ( value ) => switchEditorMode( value ) }
		>
			<Menu.GroupLabel>{ __( 'Editor' ) }</Menu.GroupLabel>
			{ choices.map( ( choice ) => (
				<Menu.RadioItem
					key={ choice.value }
					value={ choice.value }
					disabled={ choice.disabled }
					shortcut={ choice.shortcut }
				>
					<Menu.ItemLabel>{ choice.label }</Menu.ItemLabel>
					{ !! choice.info && (
						<Menu.ItemDescription>
							{ choice.info }
						</Menu.ItemDescription>
					) }
				</Menu.RadioItem>
			) ) }
		</Menu.RadioGroup>
	);
}

export default ModeSwitcher;
