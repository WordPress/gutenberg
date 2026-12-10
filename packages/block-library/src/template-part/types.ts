export interface TemplatePartAttributes extends Record< string, unknown > {
	slug?: string;
	theme?: string;
	tagName?: string;
	area?: string;
	content?: Record< string, Record< string, unknown > >;
	layout?: Record< string, unknown > & { inherit?: boolean };
}
