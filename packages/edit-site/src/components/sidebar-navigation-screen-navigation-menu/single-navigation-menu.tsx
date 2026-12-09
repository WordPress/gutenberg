import { __ } from '@wordpress/i18n';
import { decodeEntities } from '@wordpress/html-entities';
import { addQueryArgs } from '@wordpress/url';
import { privateApis as routerPrivateApis } from '@wordpress/router';
import { Button as WCButton } from '@wordpress/components';
import { backup } from '@wordpress/icons';
import { SidebarNavigationScreenWrapper } from '../sidebar-navigation-screen-navigation-menus';
import ScreenNavigationMoreMenu from './more-menu';
import NavigationMenuEditor from './navigation-menu-editor';
import buildNavigationLabel from '../sidebar-navigation-screen-navigation-menus/build-navigation-label';
import { unlock } from '../../lock-unlock';
import type { SingleNavigationMenuProps } from './types';

const { useHistory } = unlock( routerPrivateApis );

// The `Navigation` entity type doesn't describe `_links`, which the REST
// response carries.
interface RevisionLinks {
	_links?: {
		'version-history'?: { count?: number }[];
		'predecessor-version'?: { id?: number }[];
	};
}

export default function SingleNavigationMenu( {
	navigationMenu,
	backPath,
	handleDelete,
	handleDuplicate,
	handleSave,
}: SingleNavigationMenuProps ) {
	const history = useHistory();
	const menuTitle = navigationMenu?.title?.rendered;
	const links = ( navigationMenu as RevisionLinks | null | undefined )
		?._links;
	const revisionsCount = links?.[ 'version-history' ]?.[ 0 ]?.count ?? 0;
	const lastRevisionId = links?.[ 'predecessor-version' ]?.[ 0 ]?.id ?? null;
	// Match the editor's Revisions panel: a single revision has nothing to
	// compare against.
	const hasRevisions = !! lastRevisionId && revisionsCount > 1;

	const openRevisions = () => {
		// The editor reads `revision` from the URL and opens its visual
		// revisions view on that revision.
		history.navigate(
			addQueryArgs( `/wp_navigation/${ navigationMenu?.id }`, {
				canvas: 'edit',
				revision: lastRevisionId,
			} )
		);
	};

	return (
		<SidebarNavigationScreenWrapper
			actions={
				<>
					{ hasRevisions && (
						<WCButton
							icon={ backup }
							label={ __( 'Revisions' ) }
							onClick={ openRevisions }
							size="compact"
						/>
					) }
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
		>
			<NavigationMenuEditor navigationMenuId={ navigationMenu?.id } />
		</SidebarNavigationScreenWrapper>
	);
}
