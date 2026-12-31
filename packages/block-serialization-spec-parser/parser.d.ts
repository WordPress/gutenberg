/**
 * Types for the parser that PEG.js generates from `grammar.pegjs`.
 * Keep them in sync with the objects the grammar returns.
 */

export interface Block {
	/**
	 * Block name, `null` for freeform HTML outside of blocks.
	 */
	blockName: string | null;
	/**
	 * Parsed block attributes, an empty object when there are none.
	 */
	attrs: Record< string, unknown >;
	innerBlocks: Array< Block >;
	innerHTML: string;
	/**
	 * HTML chunks, with `null` where each inner block goes.
	 */
	innerContent: Array< string | null >;
}

export interface ParseOptions {
	startRule?: 'Block_List';
}

export interface Location {
	start: { offset: number; line: number; column: number };
	end: { offset: number; line: number; column: number };
}

export type Expectation =
	| { type: 'literal'; text: string; ignoreCase: boolean }
	| {
			type: 'class';
			parts: Array< string | [ string, string ] >;
			inverted: boolean;
			ignoreCase: boolean;
	  }
	| { type: 'any' }
	| { type: 'end' }
	| { type: 'other'; description: string };

export class SyntaxError extends Error {
	constructor(
		message: string,
		expected: Array< Expectation > | null,
		found: string | null,
		location: Location
	);
	static buildMessage(
		expected: Array< Expectation >,
		found: string | null
	): string;
	expected: Array< Expectation > | null;
	found: string | null;
	location: Location;
	name: 'SyntaxError';
}

/**
 * Parses a serialized post into its list of blocks.
 *
 * @param input   Serialized post content.
 * @param options Parser options.
 *
 * @return Parsed blocks.
 */
export function parse( input: string, options?: ParseOptions ): Array< Block >;
