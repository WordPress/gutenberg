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
import { useNoteLock } from './use-note-lock';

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
	const { isValid, isClassicBlock, shortcut } = useSelect(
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
				shortcut: select(
					keyboardShortcutsStore
				).getShortcutRepresentation( 'core/editor/new-note' ),
			};
		},
		[ clientIds ]
	);
	const { lockedActions } = useNoteLock();

	if ( ! isValid ) {
		return null;
	}

	const isLocked = lockedActions.has( 'create' );
	const isDisabled = isDistractionFree || isClassicBlock || isLocked;

	let infoText: string | undefined;

	if ( isDistractionFree ) {
		infoText = __( 'Notes are disabled in distraction free mode.' );
	} else if ( isClassicBlock ) {
		infoText = __( 'Convert to blocks to add notes.' );
	} else if ( isLocked ) {
		infoText = __( 'Notes are locked for this post.' );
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
