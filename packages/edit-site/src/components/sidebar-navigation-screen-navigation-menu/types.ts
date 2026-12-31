import type { Navigation } from '@wordpress/core-data';
import type { SidebarNavigationScreenProps } from '../sidebar-navigation-screen/types';

export interface DeleteConfirmDialogProps {
	onClose: () => void;
	onConfirm: () => void;
}

export interface NavigationMenuEdits {
	title: string;
}

export interface RenameModalProps {
	menuTitle: string;
	onClose: () => void;
	onSave: ( edits: NavigationMenuEdits ) => void;
}

export interface ScreenNavigationMoreMenuProps {
	onDelete: DeleteConfirmDialogProps[ 'onConfirm' ];
	onSave: RenameModalProps[ 'onSave' ];
	onDuplicate: () => void;
	menuTitle: RenameModalProps[ 'menuTitle' ];
	menuId?: number;
}

export interface SidebarNavigationScreenNavigationMenuProps {
	backPath?: SidebarNavigationScreenProps[ 'backPath' ];
}

export interface SingleNavigationMenuProps {
	navigationMenu?: Navigation | null;
	backPath?: SidebarNavigationScreenProps[ 'backPath' ];
	handleDelete: ScreenNavigationMoreMenuProps[ 'onDelete' ];
	handleDuplicate: ScreenNavigationMoreMenuProps[ 'onDuplicate' ];
	handleSave: ScreenNavigationMoreMenuProps[ 'onSave' ];
}

export interface NavigationMenuEditorProps {
	navigationMenuId?: number;
}
