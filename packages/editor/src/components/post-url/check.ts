import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import type { ReactNode } from 'react';
import { store as editorStore } from '../../store';

/**
 * Check if the post URL is valid and visible.
 *
 * @param props          The component props.
 * @param props.children The child components.
 *
 * @return The child components if the post URL is valid and visible, otherwise null.
 */
export default function PostURLCheck( { children }: { children: ReactNode } ) {
	const isVisible = useSelect( ( select ) => {
		const postTypeSlug = select( editorStore ).getCurrentPostType();
		if ( ! postTypeSlug ) {
			return false;
		}
		const postType = select( coreStore ).getPostType( postTypeSlug ) as
			{ viewable?: boolean } | undefined;
		if ( ! postType?.viewable ) {
			return false;
		}

		const post = select( editorStore ).getCurrentPost() as {
			link?: string;
		};
		if ( ! post.link ) {
			return false;
		}

		const permalinkParts = select( editorStore ).getPermalinkParts();
		if ( ! permalinkParts ) {
			return false;
		}

		return true;
	}, [] );

	if ( ! isVisible ) {
		return null;
	}

	return children;
}
