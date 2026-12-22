import { __ } from '@wordpress/i18n';
import { useSelect, useDispatch } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

/**
 * Post types that are edited in isolation, where patterns are never treated
 * as content-only sections, so there is nothing to switch.
 */
const ISOLATED_POST_TYPES = [ 'wp_template_part', 'wp_block', 'wp_navigation' ];

/**
 * POC: lets the user choose between editing the document pattern by pattern
 * (the default) or block by block.
 *
 * "Pattern content" is the existing content-only section behaviour and "Block content" turns
 * it off, exactly as the "Enable editing all patterns" command does. The
 * choice lives in the editor settings, so nothing new is saved and it resets
 * when the editor reloads.
 */
function EditingModeSwitcher() {
	const { isBlockEditing, isHidden } = useSelect( ( select ) => {
		const { getEditorSettings, getCurrentPostType, getEditorMode } =
			select( editorStore );
		const settings = getEditorSettings();
		return {
			isBlockEditing:
				!! settings.disableContentOnlyForUnsyncedPatterns &&
				!! settings.disableContentOnlyForTemplateParts,
			// The code editor has no blocks or patterns to switch between.
			isHidden:
				getEditorMode() === 'text' ||
				ISOLATED_POST_TYPES.includes( getCurrentPostType() ?? '' ),
		};
	}, [] );
	const { updateEditorSettings } = useDispatch( editorStore );
	// eslint-disable-next-line @wordpress/no-unused-vars-before-return
	const { stopEditingContentOnlySection } = unlock(
		useDispatch( blockEditorStore )
	);

	if ( isHidden ) {
		return null;
	}

	return (
		<>
			<Menu.Separator />
			<Menu.RadioGroup
				value={ isBlockEditing ? 'block' : 'pattern' }
				onValueChange={ ( value ) => {
					const disableContentOnly = value === 'block';
					stopEditingContentOnlySection();
					updateEditorSettings( {
						disableContentOnlyForUnsyncedPatterns:
							disableContentOnly,
						disableContentOnlyForTemplateParts: disableContentOnly,
					} );
				} }
			>
				<Menu.GroupLabel>{ __( 'Content' ) }</Menu.GroupLabel>
				<Menu.RadioItem value="pattern">
					<Menu.ItemLabel>{ __( 'Pattern content' ) }</Menu.ItemLabel>
				</Menu.RadioItem>
				<Menu.RadioItem value="block">
					<Menu.ItemLabel>{ __( 'Block content' ) }</Menu.ItemLabel>
				</Menu.RadioItem>
			</Menu.RadioGroup>
		</>
	);
}

export default EditingModeSwitcher;
