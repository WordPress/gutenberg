export interface PatternItem {
	name: string;
	content: string;
	source?: string;
	blockTypes?: string[];
	templateTypes?: string[];
	keywords?: string[];
	[ key: string ]: unknown;
}

export interface TemplateRef {
	area?: string;
	name?: string;
	slug?: string;
}
