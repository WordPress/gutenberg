import { useEntityRecord, store as coreStore } from '@wordpress/core-data';
import type { Navigation } from '@wordpress/core-data';
import { Spinner as WCSpinner } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { privateApis as routerPrivateApis } from '@wordpress/router';
import { SidebarNavigationScreenWrapper } from '../sidebar-navigation-screen-navigation-menus';
import SingleNavigationMenu from './single-navigation-menu';
import useNavigationMenuHandlers from './use-navigation-menu-handlers';
import { unlock } from '../../lock-unlock';
import type {
	NavigationMenuEdits,
	SidebarNavigationScreenNavigationMenuProps,
} from './types';

const { useLocation } = unlock( routerPrivateApis );

export const postType = `wp_navigation`;

export default function SidebarNavigationScreenNavigationMenu( {
	backPath,
}: SidebarNavigationScreenNavigationMenuProps ) {
	const {
		params: { postId },
	} = useLocation();

	const { record: navigationMenu, isResolving } =
		useEntityRecord< Navigation >( 'postType', postType, postId );

	const { isSaving, isDeleting } = useSelect(
		( select ) => {
			const { isSavingEntityRecord, isDeletingEntityRecord } =
				select( coreStore );

			return {
				isSaving: isSavingEntityRecord( 'postType', postType, postId ),
				isDeleting: isDeletingEntityRecord(
					'postType',
					postType,
					postId
				),
			};
		},
		[ postId ]
	);

	// A menu fetched again, as after a page publish adds a link to it, keeps
	// the screen in place rather than swapping it for a spinner.
	const isLoading =
		( isResolving && ! navigationMenu ) || isSaving || isDeleting;

	const { handleSave, handleDelete, handleDuplicate } =
		useNavigationMenuHandlers();

	const _handleDelete = () => handleDelete( navigationMenu );
	const _handleSave = ( edits: NavigationMenuEdits ) =>
		handleSave( navigationMenu, edits );
	const _handleDuplicate = () => handleDuplicate( navigationMenu );

	if ( isLoading ) {
		return (
			<SidebarNavigationScreenWrapper
				description={
					( globalThis as any ).__experimentalNavigationMenuEditing
						? null
						: __(
								'Navigation Menus are a curated collection of blocks that allow visitors to get around your site.'
							)
				}
				backPath={ backPath }
			>
				<WCSpinner className="edit-site-sidebar-navigation-screen-navigation-menus__loading" />
			</SidebarNavigationScreenWrapper>
		);
	}

	if ( ! isLoading && ! navigationMenu ) {
		return (
			<SidebarNavigationScreenWrapper
				description={
					( globalThis as any ).__experimentalNavigationMenuEditing
						? __( 'Menu missing.' )
						: __( 'Navigation Menu missing.' )
				}
				backPath={ backPath }
			/>
		);
	}

	return (
		<SingleNavigationMenu
			navigationMenu={ navigationMenu }
			backPath={ backPath }
			handleDelete={ _handleDelete }
			handleSave={ _handleSave }
			handleDuplicate={ _handleDuplicate }
		/>
	);
}
