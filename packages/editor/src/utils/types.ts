export interface TemplateItem {
	title?: string;
}

export interface TermInput {
	id: number | string;
	parent?: number | string;
	name?: string;
}

export type TermTreeNode< T extends TermInput = TermInput > = T & {
	parent: number | string | undefined;
	children: TermTreeNode< T >[];
};

export interface TermWithName {
	name: string;
}

export type DeviceType = 'Desktop' | 'Tablet' | 'Mobile';

export interface ViewportSettings {
	mobile?: string;
	tablet?: string;
}

export interface SiteSettings {
	page_on_front?: number;
	page_for_posts?: number;
	page_for_privacy_policy?: number;
}
