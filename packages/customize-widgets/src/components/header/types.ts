import type { InserterOuterSection } from '../../types';
import type { SetIsInserterOpened } from '../inserter/types';

export interface HeaderProps {
	/**
	 * The sidebar adapter of the sidebar that is being edited.
	 */
	sidebar: {
		hasUndo: () => boolean;
		hasRedo: () => boolean;
		undo: () => void;
		redo: () => void;
		subscribeHistory: ( callback: () => void ) => () => void;
	};
	/**
	 * The Customizer section that holds the inserter.
	 */
	inserter: Pick< InserterOuterSection, 'contentContainer' >;
	isInserterOpened: boolean;
	setIsInserterOpened: SetIsInserterOpened;
	isFixedToolbarActive: boolean;
}
