import { store as blockEditorStore } from '@wordpress/block-editor';
import { Button as WCButton } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import useEditedSectionDetails from '../document-bar/useEditedSectionDetails';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

/**
 * Goes back to the document that the open one was reached from, such as the
 * page whose header is being edited. A template part or a pattern can also be
 * edited in place, inside its document, and this then goes back to the whole
 * of it.
 *
 * There is no button for a document that was opened for itself.
 */
export default function PreviousDocumentButton() {
	const editedSection = useEditedSectionDetails();
	const onNavigateToPreviousEntityRecord = useSelect(
		( select ) =>
			(
				select( editorStore ).getEditorSettings() as {
					onNavigateToPreviousEntityRecord?: () => void;
				}
			 ).onNavigateToPreviousEntityRecord,
		[]
	);
	const blockEditorActions = useDispatch( blockEditorStore );

	if ( ! editedSection && ! onNavigateToPreviousEntityRecord ) {
		return null;
	}

	return (
		<WCButton
			className="editor-header__previous-document"
			variant="secondary"
			size="compact"
			onClick={ () =>
				editedSection
					? unlock(
							blockEditorActions
						).stopEditingContentOnlySection()
					: onNavigateToPreviousEntityRecord?.()
			}
		>
			{ __( 'Back' ) }
		</WCButton>
	);
}
