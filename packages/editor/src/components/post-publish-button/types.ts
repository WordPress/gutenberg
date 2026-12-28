export interface SavedEntity {
	kind: string;
	name: string;
	key: string | number;
}

export interface PostPublishButtonProps {
	forceIsDirty?: boolean;
	isOpen?: boolean;
	isToggle?: boolean;
	onSubmit?: () => void;
	onToggle?: () => void;
	setEntitiesSavedStatesCallback?: (
		fn: () => ( savedEntities: SavedEntity[] ) => void
	) => void;
}
