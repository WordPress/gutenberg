import { MenuItem } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import {
	privateApis as blockEditorPrivateApis,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import { getUnregisteredTypeHandlerName } from '@wordpress/blocks';
import { store as keyboardShortcutsStore } from '@wordpress/keyboard-shortcuts';
import { unlock } from '../../lock-unlock';
import { getSeparatelySavedAncestor } from './utils/note-target';

const { NoteIconSlotFill } = unlock( blockEditorPrivateApis );

function NoteMenuItem( {
	clientIds,
	onClick,
	isDistractionFree,
}: {
	clientIds: string[];
	onClick: () => void;
	isDistractionFree?: boolean;
} ) {
	const { isValid, isClassicBlock, savedByAncestor, shortcut } = useSelect(
		( select ) => {
			const { getBlockName, isBlockValid } = select( blockEditorStore );
			return {
				isValid: clientIds.every(
					( clientId ) =>
						isBlockValid( clientId ) &&
						getBlockName( clientId ) !==
							getUnregisteredTypeHandlerName()
				),
				isClassicBlock: clientIds.some(
					( clientId ) => getBlockName( clientId ) === 'core/freeform'
				),
				savedByAncestor: clientIds
					.map( ( clientId ) =>
						getSeparatelySavedAncestor( select, clientId )
					)
					.find( Boolean ),
				shortcut: select(
					keyboardShortcutsStore
				).getShortcutRepresentation( 'core/editor/new-note' ),
			};
		},
		[ clientIds ]
	);

	if ( ! isValid ) {
		return null;
	}

	const isDisabled =
		isDistractionFree || isClassicBlock || !! savedByAncestor;

	let infoText: string | undefined;

	if ( isDistractionFree ) {
		infoText = __( 'Notes are disabled in distraction free mode.' );
	} else if ( isClassicBlock ) {
		infoText = __( 'Convert to blocks to add notes.' );
	} else if ( savedByAncestor === 'core/template-part' ) {
		infoText = __( 'Edit the template part to add notes.' );
	} else if ( savedByAncestor === 'core/navigation' ) {
		infoText = __( 'Add notes to the Navigation block instead.' );
	}

	return (
		<MenuItem
			onClick={ onClick }
			disabled={ isDisabled }
			info={ infoText }
			shortcut={ shortcut as string | undefined }
		>
			{ __( 'Add note' ) }
		</MenuItem>
	);
}

export function AddNoteMenuItem( {
	onClick,
	isDistractionFree,
}: {
	onClick?: ( clientIds: string[] ) => void;
	isDistractionFree?: boolean;
} ) {
	return (
		<NoteIconSlotFill.Fill>
			{ ( {
				clientIds,
				onClose,
			}: {
				clientIds: string[];
				onClose: () => void;
			} ) => (
				<NoteMenuItem
					clientIds={ clientIds }
					isDistractionFree={ isDistractionFree }
					onClick={ () => {
						onClick!( clientIds );
						onClose();
					} }
				/>
			) }
		</NoteIconSlotFill.Fill>
	);
}
