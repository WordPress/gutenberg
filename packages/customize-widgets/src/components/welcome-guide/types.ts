import type { SidebarWidget } from '../../types';

export interface WelcomeGuideProps {
	/**
	 * The sidebar adapter of the sidebar that is being edited.
	 */
	sidebar: {
		getWidgets: () => SidebarWidget[];
	};
}
