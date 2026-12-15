import { __ } from '@wordpress/i18n';
import { decodeEntities } from '@wordpress/html-entities';
import { privateApis as blockLibraryPrivateApis } from '@wordpress/block-library';
import { unlock } from '../../lock-unlock';
import { SidebarNavigationScreenWrapper } from '../sidebar-navigation-screen-navigation-menus';
import ScreenNavigationMoreMenu from './more-menu';
import NavigationMenuEditor from './navigation-menu-editor';
import buildNavigationLabel from '../sidebar-navigation-screen-navigation-menus/build-navigation-label';
import type { SingleNavigationMenuProps } from './types';

const { AutoAddPagesControl } = unlock( blockLibraryPrivateApis );

const AUTO_ADD_PAGES_META_KEY = 'wp_navigation_auto_add_pages';

export default function SingleNavigationMenu( {
	navigationMenu,
	backPath,
	handleDelete,
	handleDuplicate,
	handleSave,
}: SingleNavigationMenuProps ) {
	const menuTitle = navigationMenu?.title?.rendered;
	// The REST API lists every registered meta key, so a WordPress release
	// without the setting's server side leaves it out, and the footer with it.
	const meta = ( navigationMenu as { meta?: object } | null | undefined )
		?.meta;
	const hasAutoAddPagesSetting = !! meta && AUTO_ADD_PAGES_META_KEY in meta;

	return (
		<SidebarNavigationScreenWrapper
			actions={
				<>
					<ScreenNavigationMoreMenu
						menuId={ navigationMenu?.id }
						menuTitle={ decodeEntities( menuTitle! ) }
						onDelete={ handleDelete }
						onSave={ handleSave }
						onDuplicate={ handleDuplicate }
					/>
				</>
			}
			backPath={ backPath }
			title={ buildNavigationLabel(
				navigationMenu?.title,
				navigationMenu?.id!,
				navigationMenu?.status!
			) }
			description={ __(
				'Navigation Menus are a curated collection of blocks that allow visitors to get around your site.'
			) }
			footer={
				navigationMenu?.id &&
				hasAutoAddPagesSetting && (
					<AutoAddPagesControl
						menuId={ navigationMenu.id }
						className="edit-site-sidebar-navigation-screen-navigation-menu__auto-add-pages"
					/>
				)
			}
		>
			<NavigationMenuEditor navigationMenuId={ navigationMenu?.id } />
		</SidebarNavigationScreenWrapper>
	);
}
