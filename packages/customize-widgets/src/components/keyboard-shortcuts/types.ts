export interface KeyboardShortcutsProps {
	/**
	 * Undoes the last change to the widgets of the sidebar.
	 */
	undo: () => void;
	/**
	 * Redoes the last undone change.
	 */
	redo: () => void;
	/**
	 * Saves the changes.
	 */
	save: () => void;
}
