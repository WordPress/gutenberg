import { __ } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';

interface SiteSettings {
	page_on_front?: number;
	page_for_posts?: number;
	page_for_privacy_policy?: number;
}

/**
 * Custom hook to get the page type badge for the current post on edit site view.
 *
 * @param postId postId of the current post being edited.
 */
export default function usePageTypeBadge( postId: number | string ) {
	const { isFrontPage, isPostsPage, isPrivacyPolicyPage } = useSelect(
		( select ) => {
			const { canUser, getEditedEntityRecord } = select( coreStore );
			const siteSettings = canUser( 'read', {
				kind: 'root',
				name: 'site',
			} )
				? ( getEditedEntityRecord( 'root', 'site' ) as
						SiteSettings | undefined )
				: undefined;

			const _postId = parseInt( String( postId ), 10 );

			return {
				isFrontPage: siteSettings?.page_on_front === _postId,
				isPostsPage: siteSettings?.page_for_posts === _postId,
				isPrivacyPolicyPage:
					siteSettings?.page_for_privacy_policy === _postId,
			};
		}
	);

	if ( isFrontPage ) {
		return __( 'Homepage' );
	} else if ( isPostsPage ) {
		return __( 'Posts Page' );
	} else if ( isPrivacyPolicyPage ) {
		return __( 'Privacy Policy Page' );
	}

	return false;
}
