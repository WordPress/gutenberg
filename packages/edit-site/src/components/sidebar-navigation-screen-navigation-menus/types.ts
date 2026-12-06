export interface LeafMoreMenuProps {
	clientId: string;
	updateExpansion: ( action: { type: string; clientIds: string[] } ) => void;
	setInsertedBlockClientId: ( clientId: string | null ) => void;
	[ key: string ]: unknown;
}

/**
 * The attributes of a navigation item that the menu reads.
 */
export interface NavigationItemAttributes {
	kind?: string;
	id?: number;
	type?: string;
}

export interface NavigationMenuContentProps {
	rootClientId: string;
}
