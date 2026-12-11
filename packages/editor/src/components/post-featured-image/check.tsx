import type { ReactNode } from 'react';
import PostTypeSupportCheck from '../post-type-support-check';
import ThemeSupportCheck from '../theme-support-check';

/**
 * Wrapper component that renders its children only if the post type supports a featured image
 * and the theme supports post thumbnails.
 *
 * @param props          Props.
 * @param props.children Children to be rendered.
 *
 * @return The rendered component.
 */
function PostFeaturedImageCheck( { children }: { children: ReactNode } ) {
	return (
		<ThemeSupportCheck supportKeys="post-thumbnails">
			<PostTypeSupportCheck supportKeys="thumbnail">
				{ children }
			</PostTypeSupportCheck>
		</ThemeSupportCheck>
	);
}

export default PostFeaturedImageCheck;
