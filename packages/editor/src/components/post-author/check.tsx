import { useSelect } from '@wordpress/data';
import type { ReactNode } from 'react';
import PostTypeSupportCheck from '../post-type-support-check';
import { store as editorStore } from '../../store';

/**
 * Wrapper component that renders its children only if the post type supports the author.
 *
 * @param props          The component props.
 * @param props.children Children to be rendered.
 *
 * @return The component to be rendered. Return `null` if the post type doesn't
 * supports the author or if there are no authors available.
 */
export default function PostAuthorCheck( {
	children,
}: {
	children: ReactNode;
} ) {
	const { hasAssignAuthorAction } = useSelect( ( select ) => {
		const post = select( editorStore ).getCurrentPost() as {
			_links?: Record< string, unknown >;
		};
		const canAssignAuthor = post?._links?.[ 'wp:action-assign-author' ]
			? true
			: false;
		return {
			hasAssignAuthorAction: canAssignAuthor,
		};
	}, [] );

	if ( ! hasAssignAuthorAction ) {
		return null;
	}

	return (
		<PostTypeSupportCheck supportKeys="author">
			{ children }
		</PostTypeSupportCheck>
	);
}
