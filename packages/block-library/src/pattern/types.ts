export interface PatternAttributes extends Record< string, unknown > {
	slug?: string;
}

export interface PatternBlockNode {
	name: string;
	attributes: {
		slug?: string;
		[ key: string ]: unknown;
	};
	innerBlocks?: PatternBlockNode[];
}

export interface PatternDependencyInput {
	name: string;
	blocks: PatternBlockNode[];
}

export type PatternParser = ( pattern: PatternDependencyInput ) => void;
