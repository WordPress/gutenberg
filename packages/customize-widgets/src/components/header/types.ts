import type { InserterOuterSection } from '../../types';
import type { SetIsInserterOpened } from '../inserter/types';
import type SidebarAdapter from '../sidebar-block-editor/sidebar-adapter';

export interface HeaderProps {
	/**
	 * The sidebar adapter of the sidebar that is being edited.
	 */
	sidebar: Pick<
		SidebarAdapter,
		'hasUndo' | 'hasRedo' | 'undo' | 'redo' | 'subscribeHistory'
	>;
	/**
	 * The Customizer section that holds the inserter.
	 */
	inserter: Pick< InserterOuterSection, 'contentContainer' >;
	isInserterOpened: boolean;
	setIsInserterOpened: SetIsInserterOpened;
	isFixedToolbarActive: boolean;
}
