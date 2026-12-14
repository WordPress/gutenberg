export interface EntitiesSavedStatesProps {
	onClose: () => void;
	renderDialog?: boolean;
	variant?: string;
	/**
	 * Called once the changes are saved.
	 */
	onSave?: () => void;
	/**
	 * An extra action to offer next to Cancel and Save.
	 */
	secondaryAction?: {
		label: string;
		onClick: () => void;
	};
}

export interface ExitSaveModalProps {
	/**
	 * The exit from `useExitWithUnsavedChanges`.
	 */
	pendingExit: {
		cancel: () => void;
		exit: () => void;
		exitWithoutSaving: () => void;
	};
}
