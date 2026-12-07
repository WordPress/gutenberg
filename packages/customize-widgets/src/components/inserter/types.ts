/**
 * Opens or closes the inserter. It takes the new state, or a function that
 * receives the current state and returns the new one.
 */
export type SetIsInserterOpened = (
	updater: boolean | ( ( isOpen: boolean ) => boolean )
) => void;

export interface InserterProps {
	setIsOpened: SetIsInserterOpened;
}
