import type {
	CustomizeSection,
	CustomizeSectionOptions,
	ExpandArgs,
} from '../types';
import type getInspectorSection from './inspector-section';
import type getInserterOuterSection from './inserter-outer-section';
import type getSidebarSection from './sidebar-section';

export interface InspectorSectionOptions extends CustomizeSectionOptions {
	/**
	 * The section of the sidebar that the inspector belongs to.
	 */
	parentSection: CustomizeSection;
}

export interface InspectorOpenOptions {
	/**
	 * The element to return the focus to when the inspector closes.
	 */
	returnFocusWhenClose?: HTMLElement | null;
}

export type InspectorSectionInstance = InstanceType<
	ReturnType< typeof getInspectorSection >
>;

export type InserterOuterSectionInstance = InstanceType<
	ReturnType< typeof getInserterOuterSection >
>;

export type SidebarSectionInstance = InstanceType<
	ReturnType< typeof getSidebarSection >
>;

/**
 * Called when the section of a sidebar expands or collapses.
 */
export type SectionExpandedSubscriber = (
	expanded: boolean,
	args: ExpandArgs
) => void;
