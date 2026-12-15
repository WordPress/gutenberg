import {
	privateApis as blockEditorPrivateApis,
	InspectorControls,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { PanelBody, Spinner as WCSpinner } from '@wordpress/components';
import { Notice } from '@wordpress/ui';
import { useSelect, useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { useContext } from '@wordpress/element';
import NavigationMenuSelector from './navigation-menu-selector';
import { unlock } from '../../lock-unlock';
import DeletedNavigationWarning from './deleted-navigation-warning';
import useNavigationMenu from '../use-navigation-menu';
import LeafMoreMenu, { AddSubmenuButton } from './leaf-more-menu';
import { NavigationLinkUI } from './navigation-link-ui';
import getPermissionNotice from './get-permission-notice';
import NavigationListViewHeader from './navigation-list-view-header';
import NavigationMenuListView from '../menu-list-view';
import { hasNavigationInnerBlockAppender } from './has-inner-block-appender';
import AutoAddPagesControl from './auto-add-pages-control';
import type {
	MainContentProps,
	MenuInspectorControlsProps,
	NavigationBlockContextValue,
} from '../types';

const actionLabel =
	/* translators: %s: The name of a menu. */ __( "Switch to '%s'" );
const { PrivateBlockContext, useListViewPanelState, useBlockDisplayTitle } =
	unlock( blockEditorPrivateApis );

const MainContent = ( {
	clientId,
	currentMenuId,
	isLoading,
	isNavigationMenuMissing,
	onCreateNew,
	expandRevision,
}: MainContentProps ) => {
	const hasChildren = useSelect(
		( select ) => {
			return !! select( blockEditorStore ).getBlockCount( clientId );
		},
		[ clientId ]
	);

	const { openListViewContentPanel } = unlock(
		useDispatch( blockEditorStore )
	);

	const {
		navigationMenu,
		isNavigationMenuReadOnly,
		canUserCreateNavigationMenus,
	} = useNavigationMenu( currentMenuId! );

	if ( currentMenuId && isNavigationMenuMissing ) {
		return (
			<DeletedNavigationWarning
				onCreateNew={ onCreateNew }
				canCreate={ canUserCreateNavigationMenus }
				isNotice
			/>
		);
	}

	if ( isLoading ) {
		return <WCSpinner />;
	}

	const permissionNotice = getPermissionNotice( {
		ref: currentMenuId,
		isNavigationMenuReadOnly,
		canUserCreateNavigationMenus,
	} );
	if ( permissionNotice ) {
		return (
			<Notice.Root intent="info">
				<Notice.Description>{ permissionNotice }</Notice.Description>
			</Notice.Root>
		);
	}

	const description = navigationMenu
		? sprintf(
				/* translators: %s: The name of a menu. */
				__( 'Structure for Navigation Menu: %s' ),
				( navigationMenu?.title as string ) || __( 'Untitled menu' )
			)
		: __(
				'You have not yet created any menus. Displaying a list of your Pages'
			);

	return (
		<div className="wp-block-navigation__menu-inspector-controls">
			{ ! hasChildren && (
				<p className="wp-block-navigation__menu-inspector-controls__empty-message">
					{ __( 'This Navigation Menu is empty.' ) }
				</p>
			) }
			<NavigationMenuListView
				key={ `${ clientId }-${ expandRevision }` }
				rootClientId={ clientId }
				isExpanded
				// One level of submenus is open at first.
				expandedLevels={ 1 }
				description={ description }
				showAppender
				showInnerBlockAppenders
				hasInnerBlockAppender={ hasNavigationInnerBlockAppender }
				appenderLabel={ __( 'Add menu item' ) }
				blockSettingsMenu={ LeafMoreMenu }
				blockActions={ AddSubmenuButton }
				additionalBlockContent={ NavigationLinkUI }
				onSelect={ openListViewContentPanel }
			/>
			{ navigationMenu?.id && (
				<AutoAddPagesControl menuId={ navigationMenu.id } />
			) }
		</div>
	);
};

const MenuInspectorControls = ( props: MenuInspectorControlsProps ) => {
	const {
		clientId,
		currentMenuId = null,
		onCreateNew,
		onSelectClassicMenu,
		onSelectNavigationMenu,
		isManageMenusButtonDisabled,
		blockEditingMode,
	} = props;

	const { isSelectionWithinCurrentSection } = useContext(
		PrivateBlockContext
	) as NavigationBlockContextValue;

	const blockTitle = useBlockDisplayTitle( {
		clientId,
		context: 'list-view',
	} );

	// Only make panel collapsible in contentOnly mode
	const showBlockTitle = isSelectionWithinCurrentSection;

	const { isOpened, expandRevision, handleToggle } =
		useListViewPanelState( clientId );

	if ( ! showBlockTitle ) {
		return (
			<InspectorControls group="list">
				<PanelBody title={ null }>
					<NavigationListViewHeader
						clientId={ clientId }
						blockEditingMode={ blockEditingMode }
						currentMenuId={ currentMenuId }
						onSelectClassicMenu={ onSelectClassicMenu }
						onSelectNavigationMenu={ onSelectNavigationMenu }
						onCreateNew={ onCreateNew }
						isManageMenusButtonDisabled={
							isManageMenusButtonDisabled
						}
					/>
					<MainContent
						{ ...props }
						expandRevision={ expandRevision }
					/>
				</PanelBody>
			</InspectorControls>
		);
	}

	// ContentOnly mode: use collapsible PanelBody
	return (
		<InspectorControls group="list">
			<PanelBody
				title={ blockTitle }
				opened={ isOpened }
				onToggle={ handleToggle }
			>
				{ blockEditingMode === 'default' && (
					<NavigationMenuSelector
						currentMenuId={ currentMenuId }
						onSelectClassicMenu={ onSelectClassicMenu }
						onSelectNavigationMenu={ onSelectNavigationMenu }
						onCreateNew={ onCreateNew }
						actionLabel={ actionLabel }
						isManageMenusButtonDisabled={
							isManageMenusButtonDisabled
						}
					/>
				) }
				<MainContent { ...props } expandRevision={ expandRevision } />
			</PanelBody>
		</InspectorControls>
	);
};

export default MenuInspectorControls;
