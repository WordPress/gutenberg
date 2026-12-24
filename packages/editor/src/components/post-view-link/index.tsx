import { __ } from '@wordpress/i18n';
import { Button as WCButton } from '@wordpress/components';
import { external } from '@wordpress/icons';
import { store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { store as preferencesStore } from '@wordpress/preferences';
import { store as editorStore } from '../../store';
import usePostViewTarget from '../../utils/use-post-view-target';
import AdminBarItem from './admin-bar-item';

export default function PostViewLink() {
	const { hasLoaded, permalink, isPublished, label, postId, showIconLabels } =
		useSelect( ( select ) => {
			// Grab post type to retrieve the view_item label.
			const postTypeSlug = select( editorStore ).getCurrentPostType();
			const postType = select( coreStore ).getPostType( postTypeSlug! );
			const { get } = select( preferencesStore );

			return {
				permalink: select( editorStore ).getPermalink(),
				postId: select( editorStore ).getCurrentPostId(),
				isPublished: select( editorStore ).isCurrentPostPublished(),
				label: postType?.labels?.view_item,
				hasLoaded: !! postType,
				showIconLabels: get( 'core', 'showIconLabels' ),
			};
		}, [] );
	const viewTarget = usePostViewTarget( postId, permalink );

	// Only render the view button if the post is published and has a permalink.
	if ( ! isPublished || ! permalink || ! hasLoaded ) {
		return null;
	}

	const viewLabel = label || __( 'View post' );

	return (
		<>
			<AdminBarItem href={ permalink } label={ viewLabel } />
			<WCButton
				icon={ external }
				label={ viewLabel }
				href={ permalink }
				target={ viewTarget }
				showTooltip={ ! showIconLabels }
				size="compact"
			/>
		</>
	);
}
