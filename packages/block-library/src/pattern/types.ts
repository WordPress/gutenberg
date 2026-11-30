import type { Block } from '@wordpress/blocks';

export interface PatternAttributes extends Record< string, unknown > {
	slug?: string;
}

export interface PatternBlockNode {
	name: string;
	attributes?: {
		slug?: string;
		[ key: string ]: unknown;
	};
	slug?: string;
	innerBlocks?: PatternBlockNode[];
}

export interface PatternDependencyInput {
	name: string;
	blocks: PatternBlockNode[];
}

export interface ParsedPattern {
	name: string;
	title?: string;
	categories?: string[];
	blocks: Block[];
}
