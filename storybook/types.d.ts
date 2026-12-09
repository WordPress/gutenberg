import type {
	Addon_OptionsParameterV7 as OptionsParameter,
	API_HashEntry as HashEntry,
} from 'storybook/internal/types';
import type { Badge } from 'storybook-addon-tag-badges/manager-helpers';

/**
 * A badge definition, keyed in `badges.ts` by the tag that triggers it.
 */
export interface BadgeDefinition {
	/**
	 * The icon the sidebar shows next to the component name.
	 */
	icon?: string;
	/**
	 * The badge text.
	 */
	title: string;
	/**
	 * The style passed on to the tag badges addon.
	 */
	styles?: Badge[ 'style' ];
	/**
	 * The tooltip shown on the badge.
	 */
	tooltip: {
		title: string;
		desc: string;
		links?: { title: string; href: string }[];
	};
}

/**
 * A sidebar entry. Root, group and component entries list their children;
 * docs and story entries have none.
 */
export type SidebarItem = HashEntry & { children?: string[] };

export interface SidebarLabelProps {
	item: HashEntry;
}

/**
 * The preview parameters. They type `options.storySort` from outside, since
 * Storybook evaluates its source as JavaScript.
 */
export interface PreviewParameters {
	options: OptionsParameter;
	[ key: string ]: unknown;
}

declare module 'storybook/internal/types' {
	interface Parameters {
		componentStatus?: {
			status:
				| 'recommended'
				| 'use-with-caution'
				| 'not-recommended'
				| 'unaudited';
			whereUsed: 'global' | 'editor';
			notes?: string;
		};
	}
}
