import type { ReactNode } from 'react';
import type { Tabs as _Tabs } from '@base-ui/react/tabs';
import type { ComponentProps } from '../utils/types';

export type TabRootProps = ComponentProps< typeof _Tabs.Root > & {
	/**
	 * The content to be rendered inside the component.
	 */
	children?: ReactNode;
};

export type TabListProps = ComponentProps< typeof _Tabs.List > & {
	/**
	 * The content to be rendered inside the component.
	 */
	children?: ReactNode;
	/**
	 * The visual variant of the tab list.
	 *
	 * - `default`: the tabs sit on a track that spans the container, and the
	 *   selected tab is a lighter surface.
	 * - `minimal`: the tabs have no track, and a line marks the selected tab.
	 *
	 * @default "default"
	 */
	variant?: 'minimal' | 'default';
	/**
	 * Whether horizontal tabs share the width of the list equally. By default,
	 * tabs are as wide as their labels.
	 *
	 * Use it for a few short labels or icons that should span a narrow
	 * container, such as a sidebar.
	 *
	 * @default false
	 */
	fill?: boolean;
};

export type TabProps = ComponentProps< typeof _Tabs.Tab > & {
	/**
	 * The content to be rendered inside the component.
	 */
	children?: ReactNode;
};

export type TabPanelProps = ComponentProps< typeof _Tabs.Panel > & {
	/**
	 * The content to be rendered inside the component.
	 */
	children?: ReactNode;
};
