import { __ } from '@wordpress/i18n';
import { Button as WCButton } from '@wordpress/components';
import { external } from '@wordpress/icons';
import { store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import { store as preferencesStore } from '@wordpress/preferences';
import { store as editorStore } from '../../store';
import usePostViewTarget from '../../utils/use-post-view-target';

function usePostViewLink() {
	const { postId, ...viewLink } = useSelect( ( select ) => {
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
	const viewTarget = usePostViewTarget( postId, viewLink.permalink );

	return { ...viewLink, viewTarget };
}

export default function PostViewLink() {
	const {
		hasLoaded,
		permalink,
		isPublished,
		label,
		showIconLabels,
		viewTarget,
	} = usePostViewLink();

	// Only render the view button if the post is published and has a permalink.
	if ( ! isPublished || ! permalink || ! hasLoaded ) {
		return null;
	}

	return (
		<WCButton
			icon={ external }
			label={ label || __( 'View post' ) }
			href={ permalink }
			target={ viewTarget }
			showTooltip={ ! showIconLabels }
			size="compact"
		/>
	);
}

export function PostViewLinkMenuItem() {
	const { hasLoaded, permalink, isPublished, label, viewTarget } =
		usePostViewLink();

	if ( ! isPublished || ! permalink || ! hasLoaded ) {
		return null;
	}

	return (
		<Menu.LinkItem
			href={ permalink }
			target={ viewTarget }
			openInNewTab
			closeOnClick
		>
			<Menu.ItemLabel>{ label || __( 'View post' ) }</Menu.ItemLabel>
		</Menu.LinkItem>
	);
}
