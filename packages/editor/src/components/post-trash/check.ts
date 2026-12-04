import { useSelect } from '@wordpress/data';
import type { ReactNode } from 'react';
import { store as coreStore } from '@wordpress/core-data';
import { store as editorStore } from '../../store';
import { GLOBAL_POST_TYPES } from '../../store/constants';

/**
 * Wrapper component that renders its children only if the post can be trashed.
 *
 * @param props          The component props.
 * @param props.children The child components.
 *
 * @return The rendered child components or null if the post can't be trashed.
 */
export default function PostTrashCheck( {
	children,
}: {
	children?: ReactNode;
} ) {
	const { canTrashPost } = useSelect( ( select ) => {
		const { isEditedPostNew, getCurrentPostId, getCurrentPostType } =
			select( editorStore );
		const { canUser } = select( coreStore );
		const postType = getCurrentPostType();
		const postId = getCurrentPostId();
		const isNew = isEditedPostNew();
		const canUserDelete = !! postId
			? canUser( 'delete', {
					kind: 'postType',
					name: postType!,
					id: postId,
				} )
			: false;

		return {
			canTrashPost:
				( ! isNew || postId ) &&
				canUserDelete &&
				! GLOBAL_POST_TYPES.includes( postType! ),
		};
	}, [] );
	if ( ! canTrashPost ) {
		return null;
	}

	return children;
}
