import { decodeEntities } from '@wordpress/html-entities';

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

/**
 * Returns terms in a tree form.
 *
 * @param flatTerms Array of terms in flat format.
 *
 * @return Array of terms in tree format.
 */
export function buildTermsTree< T extends TermInput >(
	flatTerms: readonly T[]
): TermTreeNode< T >[] {
	const flatTermsWithParentAndChildren: TermTreeNode< T >[] = flatTerms.map(
		( term ) => {
			return {
				children: [],
				parent: undefined,
				...term,
			};
		}
	);

	// All terms should have a `parent` because we're about to index them by it.
	if (
		flatTermsWithParentAndChildren.some(
			( { parent } ) => parent === undefined
		)
	) {
		return flatTermsWithParentAndChildren;
	}

	const termsById: Record<
		string | number,
		TermTreeNode< T >
	> = Object.create( null );
	for ( const term of flatTermsWithParentAndChildren ) {
		// The tree owns `children`, so drop whatever the input carried.
		term.children = [];
		termsById[ term.id ] = term;
	}

	// Terms whose parent is missing are unreachable, so they are dropped.
	const tree: TermTreeNode< T >[] = [];
	for ( const term of flatTermsWithParentAndChildren ) {
		const parent =
			term.parent !== undefined ? termsById[ term.parent ] : undefined;
		if ( parent ) {
			parent.children.push( term );
		} else if ( `${ term.parent }` === '0' ) {
			tree.push( term );
		}
	}

	return tree;
}

export const unescapeString = ( arg: string ) => {
	return decodeEntities( arg );
};

/**
 * Returns a term object with name unescaped.
 *
 * @param term The term object to unescape.
 *
 * @return Term object with name property unescaped.
 */
export const unescapeTerm = < T extends TermWithName >( term: T ): T => {
	return {
		...term,
		name: unescapeString( term.name ),
	};
};

/**
 * Returns an array of term objects with names unescaped.
 * The unescape of each term is performed using the unescapeTerm function.
 *
 * @param terms Array of term objects to unescape.
 *
 * @return Array of term objects unescaped.
 */
export const unescapeTerms = < T extends TermWithName >(
	terms?: T[] | null
): T[] => {
	return ( terms ?? [] ).map( unescapeTerm );
};
