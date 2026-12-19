import type { Block } from '@wordpress/blocks';

export type StyleBookCategory = {
	title: string;
	slug: string;
	blocks?: string[];
	exclude?: string[];
	include?: string[];
	subcategories?: StyleBookCategory[];
};

export type BlockExample = {
	name: string;
	title: string;
	category: string;
	content?: React.JSX.Element;
	blocks?: Block | Block[];
};

export type CategoryExamples = {
	title: string;
	slug: string;
	examples?: BlockExample[];
	subcategories?: CategoryExamples[];
};

export type StyleBookColorGroup = {
	origin: string;
	slug: string;
	title: string;
	type: 'colors' | 'gradients' | 'duotones';
};

export type Color = { slug: string };
export type Gradient = { slug: string };
export type Duotone = {
	colors: string[];
	slug: string;
};

export type ColorExampleProps = {
	colors: Color[] | Gradient[];
	type: StyleBookColorGroup[ 'type' ];
	templateColumns?: string | number;
	itemHeight?: string;
};

export type ColorOrigin = {
	name: string;
	slug: string;
	colors?: Color[];
	gradients?: Gradient[];
	duotones?: Duotone[];
};

export type MultiOriginPalettes = {
	colors?: ColorOrigin[];
	duotones?: ColorOrigin[];
	gradients?: ColorOrigin[];
};

/**
 * The notes affordances rendered beside each Style Book example.
 */
export type StyleBookNoteActions = {
	/**
	 * Unresolved note count per example name.
	 */
	counts: Record< string, number >;
	onAddNote: ( anchor: string ) => void;
	onOpenNotes: ( anchor: string ) => void;
};
