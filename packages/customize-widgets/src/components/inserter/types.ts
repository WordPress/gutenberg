import type { InsertionPoint } from '../../store/types';

/**
 * Opens or closes the inserter. It takes the new state, an insertion point to
 * open the inserter at, or a function that receives the current state and
 * returns the new one.
 */
export type SetIsInserterOpened = (
	updater: boolean | InsertionPoint | ( ( isOpen: boolean ) => boolean )
) => void;

export interface InserterProps {
	setIsOpened: SetIsInserterOpened;
}
