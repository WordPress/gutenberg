import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import type { Taxonomy } from '@wordpress/core-data';
import type { ReactNode } from 'react';
import { store as editorStore } from '../../store';

/**
 * Renders the children components only if the current post type has taxonomies.
 *
 * @param props          The component props.
 * @param props.children The children components to render.
 *
 * @return The rendered children components or null if the current post type has no taxonomies.
 */
export default function PostTaxonomiesCheck( {
	children,
}: {
	children: ReactNode;
} ) {
	const hasTaxonomies = useSelect( ( select ) => {
		const postType = select( editorStore ).getCurrentPostType();
		if ( ! postType ) {
			return false;
		}
		const taxonomies = select( coreStore ).getEntityRecords< Taxonomy >(
			'root',
			'taxonomy'
		);
		return taxonomies?.some( ( taxonomy ) =>
			taxonomy.types.includes( postType )
		);
	}, [] );
	if ( ! hasTaxonomies ) {
		return null;
	}

	return children;
}
