import type { ReactNode } from 'react';
import PostTypeSupportCheck from '../post-type-support-check';

/**
 * Component for checking if the post type supports the excerpt field.
 *
 * @param props          Props.
 * @param props.children Children to be rendered.
 *
 * @return The rendered component.
 */
function PostExcerptCheck( { children }: { children: ReactNode } ) {
	return (
		<PostTypeSupportCheck supportKeys="excerpt">
			{ children }
		</PostTypeSupportCheck>
	);
}

export default PostExcerptCheck;
