import { useMemo } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { decodeEntities } from '@wordpress/html-entities';
import { store as coreStore } from '@wordpress/core-data';
import type { User } from '@wordpress/core-data';
import { store as editorStore } from '../../store';
import { AUTHORS_QUERY, BASE_QUERY } from './constants';

export interface AuthorItem {
	value: string;
	label: string;
}

type AuthorRecord = Pick< User< 'view' >, 'id' | 'name' >;

/**
 * Maps an author record to the `{ value, label }` shape the select works with.
 *
 * @param author The author record.
 *
 * @return The select item.
 */
const authorToItem = ( author: AuthorRecord ): AuthorItem => ( {
	value: String( author.id ),
	label: decodeEntities( author.name ),
} );

/**
 * Queries the authors available for the post, optionally narrowed by a search
 * term.
 *
 * @param search The term to search authors by.
 *
 * @return The select
 * items, the currently selected item, and whether a query is in flight.
 */
export function useAuthorsQuery( search?: string ): {
	items: AuthorItem[];
	value: AuthorItem | null;
	isLoading: boolean;
} {
	const { authors, postAuthor, isLoading } = useSelect(
		( select ) => {
			const { getUser, getUsers, isResolving } = select( coreStore );
			const { getEditedPostAttribute } = select( editorStore );
			const _authorId = getEditedPostAttribute( 'author' ) as
				number | undefined;
			const query: Record< string, unknown > = { ...AUTHORS_QUERY };

			if ( search ) {
				query.search = search;
				query.search_columns = [ 'name' ];
			}

			return {
				authors: getUsers( query ) as AuthorRecord[] | undefined,
				postAuthor: _authorId
					? ( getUser( _authorId, BASE_QUERY ) as
							AuthorRecord | undefined )
					: undefined,
				isLoading: isResolving( 'getUsers', [ query ] ),
			};
		},
		[ search ]
	);

	const items = useMemo( () => {
		const fetchedAuthors = ( authors ?? [] ).map( authorToItem );

		// Ensure the current author is listed, unless these are search results,
		// where an author that does not match would be noise.
		if (
			! search &&
			postAuthor &&
			! fetchedAuthors.some(
				( { value } ) => value === String( postAuthor.id )
			)
		) {
			return [ authorToItem( postAuthor ), ...fetchedAuthors ];
		}

		return fetchedAuthors;
	}, [ authors, postAuthor, search ] );

	const value = useMemo(
		() => ( postAuthor ? authorToItem( postAuthor ) : null ),
		[ postAuthor ]
	);

	return { items, value, isLoading };
}
