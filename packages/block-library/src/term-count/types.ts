export type BracketType = 'none' | 'round' | 'square' | 'curly' | 'angle';

export interface TermCountAttributes extends Record< string, unknown > {
	bracketType: BracketType;
}

export interface TermCountBlockContext {
	termId?: string | number;
	taxonomy?: string;
}
