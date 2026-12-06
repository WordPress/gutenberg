export interface DeleteConfirmDialogProps {
	onClose: () => void;
	onConfirm: () => void;
}

export interface RenameModalProps {
	menuTitle: string;
	onClose: () => void;
	onSave: ( edits: { title: string } ) => void;
}

export interface ScreenNavigationMoreMenuProps {
	onDelete: DeleteConfirmDialogProps[ 'onConfirm' ];
	onSave: RenameModalProps[ 'onSave' ];
	onDuplicate: () => void;
	menuTitle: RenameModalProps[ 'menuTitle' ];
	menuId?: number;
}
