import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import type { ReactNode } from 'react';
import { store as editorStore } from '../../store';

/**
 * Wrapper component that renders its children only if the post type supports page attributes.
 *
 * @param props          - The component props.
 * @param props.children - The child components to render.
 *
 * @return The rendered child components or null if page attributes are not supported.
 */
export function PageAttributesCheck( { children }: { children: ReactNode } ) {
	const supportsPageAttributes = useSelect( ( select ) => {
		const { getEditedPostAttribute } = select( editorStore );
		const { getPostType } = select( coreStore );
		const postTypeSlug = getEditedPostAttribute( 'type' ) as
			string | undefined;
		const postType = postTypeSlug
			? ( getPostType( postTypeSlug ) as
					{ supports?: Record< string, boolean > } | undefined )
			: undefined;

		return !! postType?.supports?.[ 'page-attributes' ];
	}, [] );

	// Only render fields if post type supports page attributes or available templates exist.
	if ( ! supportsPageAttributes ) {
		return null;
	}

	return children;
}

export default PageAttributesCheck;
