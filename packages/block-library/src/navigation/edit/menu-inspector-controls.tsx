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
import LeafMoreMenu from './leaf-more-menu';
import { NavigationLinkUI } from './navigation-link-ui';
import getPermissionNotice from './get-permission-notice';
import NavigationListViewHeader from './navigation-list-view-header';
import type {
	MainContentProps,
	MenuInspectorControlsProps,
	NavigationBlockContextValue,
} from '../types';

const actionLabel =
	/* translators: %s: The name of a menu. */ __( "Switch to '%s'" );
const {
	PrivateListView,
	PrivateBlockContext,
	useListViewPanelState,
	useBlockDisplayTitle,
} = unlock( blockEditorPrivateApis );

const MainContent = ( {
	clientId,
	currentMenuId,
	isLoading,
	isNavigationMenuMissing,
	onCreateNew,
	expandRevision,
	isControlled = true,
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
	} = useNavigationMenu( isControlled ? currentMenuId! : undefined );

	// Uncontrolled inner blocks are not tied to a `wp_navigation` post, so
	// there is no menu to load, check permissions for, or describe.
	if ( ! isControlled ) {
		return (
			<div className="wp-block-navigation__menu-inspector-controls">
				{ ! hasChildren && (
					<p className="wp-block-navigation__menu-inspector-controls__empty-message">
						{ __( 'This Navigation block is empty.' ) }
					</p>
				) }
				<PrivateListView
					key={ `${ clientId }-${ expandRevision }` }
					rootClientId={ clientId }
					isExpanded
					description={ __( 'Structure for Navigation block' ) }
					showAppender
					blockSettingsMenu={ LeafMoreMenu }
					additionalBlockContent={ NavigationLinkUI }
					onSelect={ openListViewContentPanel }
				/>
			</div>
		);
	}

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
			<PrivateListView
				key={ `${ clientId }-${ expandRevision }` }
				rootClientId={ clientId }
				isExpanded
				description={ description }
				showAppender
				blockSettingsMenu={ LeafMoreMenu }
				additionalBlockContent={ NavigationLinkUI }
				onSelect={ openListViewContentPanel }
			/>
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
		isControlled = true,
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
						isControlled={ isControlled }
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
				{ isControlled && blockEditingMode === 'default' && (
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
