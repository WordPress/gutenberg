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
	 * @default "default"
	 */
	variant?: 'minimal' | 'default';
	/**
	 * Whether horizontal tabs share the width of the list equally, with their
	 * labels centered. By default, tabs are as wide as their labels, so the
	 * first label lines up with the content around the list.
	 *
	 * Use it for a few short labels or icons that should span a narrow
	 * container. Labels that don't fit still make the list scroll.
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
