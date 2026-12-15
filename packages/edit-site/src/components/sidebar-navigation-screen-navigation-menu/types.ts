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

/**
 * A menu record. It has `meta` when the server adds custom fields support to
 * `wp_navigation`, as the "Auto add new pages" setting does.
 */
export type NavigationMenuRecord = Navigation & {
	meta?: Record< string, unknown >;
};

export interface SingleNavigationMenuProps {
	navigationMenu?: NavigationMenuRecord | null;
	backPath?: SidebarNavigationScreenProps[ 'backPath' ];
	handleDelete: ScreenNavigationMoreMenuProps[ 'onDelete' ];
	handleDuplicate: ScreenNavigationMoreMenuProps[ 'onDuplicate' ];
	handleSave: ScreenNavigationMoreMenuProps[ 'onSave' ];
}

export interface NavigationMenuEditorProps {
	navigationMenuId?: number;
}
