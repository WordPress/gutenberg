export interface CreatedPattern {
	pattern: { id: number | string };
}

export interface CreatedTemplatePart {
	id: number | string;
}

export interface PatternCategoryTerm {
	id?: number;
	name: string;
	label: string;
}
