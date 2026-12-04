import { useSelect } from '@wordpress/data';
import type { ReactNode } from 'react';
import { store as editorStore } from '../../store';

/**
 * Wrapper component that renders its children only if post has a sticky action.
 *
 * @param props          Props.
 * @param props.children Children to be rendered.
 *
 * @return The component to be rendered or null if post type is not 'post' or hasStickyAction is false.
 */
export default function PostStickyCheck( {
	children,
}: {
	children: ReactNode;
} ) {
	const { hasStickyAction, postType } = useSelect( ( select ) => {
		const post = select( editorStore ).getCurrentPost() as {
			_links?: Record< string, unknown >;
		};
		return {
			hasStickyAction: Boolean( post._links?.[ 'wp:action-sticky' ] ),
			postType: select( editorStore ).getCurrentPostType(),
		};
	}, [] );

	if ( postType !== 'post' || ! hasStickyAction ) {
		return null;
	}

	return children;
}
