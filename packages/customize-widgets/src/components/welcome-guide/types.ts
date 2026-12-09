import type SidebarAdapter from '../sidebar-block-editor/sidebar-adapter';

export interface WelcomeGuideProps {
	/**
	 * The sidebar adapter of the sidebar that is being edited.
	 */
	sidebar: Pick< SidebarAdapter, 'getWidgets' >;
}
