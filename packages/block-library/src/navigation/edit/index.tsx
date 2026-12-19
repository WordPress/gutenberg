import clsx from 'clsx';
import { useCallback, useState, useEffect, useRef } from '@wordpress/element';
import {
	InspectorControls,
	useBlockProps,
	RecursionProvider,
	useHasRecursion,
	privateApis as blockEditorPrivateApis,
	store as blockEditorStore,
	withColors,
	ContrastChecker,
	getColorClassName,
	Warning,
	__experimentalColorGradientSettingsDropdown as ColorGradientSettingsDropdown,
	__experimentalUseMultipleOriginColorsAndGradients as useMultipleOriginColorsAndGradients,
	useBlockEditingMode,
	BlockControls,
} from '@wordpress/block-editor';
import {
	EntityProvider,
	store as coreStore,
	useEntityRecords,
} from '@wordpress/core-data';
import { useDispatch, useSelect } from '@wordpress/data';
import {
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
	ToggleControl,
	__experimentalToggleGroupControl as ToggleGroupControl,
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
	Spinner as WCSpinner,
	Notice as WCNotice,
	ToolbarButton,
	ToolbarGroup,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import type { BlockEditProps } from '@wordpress/blocks';
import type { ComponentType } from 'react';
import { speak } from '@wordpress/a11y';
import { page } from '@wordpress/icons';
import { createBlock, getBlockSupport } from '@wordpress/blocks';
import { useEvent, useInstanceId } from '@wordpress/compose';
import useNavigationMenu from '../use-navigation-menu';
import getMenuReferenceAttributes from './get-menu-reference-attributes';
import type { SelectedNavigationMenu } from './get-menu-reference-attributes';
import isSlugReferenceEnabled from '../is-slug-reference-enabled';
import Placeholder from './placeholder';
import ResponsiveWrapper from './responsive-wrapper';
import NavigationInnerBlocks from './inner-blocks';
import ReadOnlyNavigationInnerBlocks from './read-only-inner-blocks';
import NavigationMenuNameControl from './navigation-menu-name-control';
import NavigationMenuDetailsControl from './navigation-menu-details-control';
import getPermissionNotice from './get-permission-notice';
import UnsavedInnerBlocks from './unsaved-inner-blocks';
import NavigationMenuDeleteControl from './navigation-menu-delete-control';
import useNavigationNotice from './use-navigation-notice';
import OverlayMenuPreview from './overlay-menu-preview';
import OverlayPanel from './overlay-panel';
import useConvertClassicToBlockMenu, {
	CLASSIC_MENU_CONVERSION_ERROR,
	CLASSIC_MENU_CONVERSION_PENDING,
	CLASSIC_MENU_CONVERSION_SUCCESS,
} from './use-convert-classic-menu-to-block-menu';
import useCreateNavigationMenu from './use-create-navigation-menu';
import { useInnerBlocks } from './use-inner-blocks';
import { detectColors } from './utils';
import ManageMenusButton from './manage-menus-button';
import MenuInspectorControls from './menu-inspector-controls';
import DeletedNavigationWarning from './deleted-navigation-warning';
import AccessibleDescription from './accessible-description';
import AccessibleMenuDescription from './accessible-menu-description';
import { unlock } from '../../lock-unlock';
import { useToolsPanelDropdownMenuProps } from '../../utils/hooks';
import { isWithinNavigationOverlay } from '../../utils/is-within-overlay';
import useLayoutCustomProperties from './use-layout-custom-properties';
import {
	DEFAULT_BLOCK,
	NAVIGATION_OVERLAY_TEMPLATE_PART_AREA,
} from '../constants';
import type {
	ClassicMenuRecord,
	ColorToolsProps,
	CreateNavigationMenuFn,
	NavigationAddPageButtonProps,
	NavigationColorSetting,
	NavigationEditProps,
	NavigationLayoutSupportConfig,
	NavigationMenuBlockAttributes,
	NavigationMenuRecord,
	TemplatePartRecord,
	UseLayoutCustomPropertiesOptions,
} from '../types';

const { isNavigationPostEditorKey } = unlock( blockEditorPrivateApis );

/**
 * Component that renders the Add page button for the Navigation block.
 *
 * @param props          Component props.
 * @param props.clientId Block client ID.
 * @return The Add page button component or null if not applicable.
 */
function NavigationAddPageButton( { clientId }: NavigationAddPageButtonProps ) {
	const { insertBlock } = useDispatch( blockEditorStore );
	const { getBlockCount } = useSelect( blockEditorStore );

	const onAddPage = useCallback( () => {
		// Get the current number of blocks to insert at the end
		const blockCount = getBlockCount( clientId );

		// Create a new navigation link block (default block)
		const newBlock = createBlock( DEFAULT_BLOCK.name, {
			kind: DEFAULT_BLOCK.attributes.kind,
			type: DEFAULT_BLOCK.attributes.type,
		} );

		// Insert the block at the end of the navigation
		insertBlock( newBlock, blockCount, clientId );
	}, [ clientId, insertBlock, getBlockCount ] );

	return (
		<BlockControls>
			<ToolbarGroup>
				<ToolbarButton
					// @ts-expect-error -- ToolbarButton props type does not include name.
					name="add-page"
					icon={ page }
					onClick={ onAddPage }
				>
					{ __( 'Add page' ) }
				</ToolbarButton>
			</ToolbarGroup>
		</BlockControls>
	);
}

function ColorTools( {
	textColor,
	setTextColor,
	backgroundColor,
	setBackgroundColor,
	overlayTextColor,
	setOverlayTextColor,
	overlayBackgroundColor,
	setOverlayBackgroundColor,
	clientId,
	navRef,
	hasCustomOverlay,
}: ColorToolsProps ) {
	const [ detectedBackgroundColor, setDetectedBackgroundColor ] = useState<
		string | undefined
	>();
	const [ detectedColor, setDetectedColor ] = useState<
		string | undefined
	>();
	const [
		detectedOverlayBackgroundColor,
		setDetectedOverlayBackgroundColor,
	] = useState< string | undefined >();
	const [ detectedOverlayColor, setDetectedOverlayColor ] = useState<
		string | undefined
	>();

	// Detect if we're editing inside an overlay template part.
	const isWithinOverlay = useSelect( () => isWithinNavigationOverlay(), [] );

	useEffect( () => {
		detectColors(
			navRef.current,
			setDetectedColor,
			setDetectedBackgroundColor
		);

		const subMenuElement = navRef.current?.querySelector(
			'[data-type="core/navigation-submenu"] [data-type="core/navigation-link"]'
		);

		if ( ! subMenuElement ) {
			return;
		}

		// Only detect submenu overlay colors if they have previously been explicitly set.
		// This avoids the contrast checker from reporting on inherited submenu colors and
		// showing the contrast warning twice.
		if ( overlayTextColor.color || overlayBackgroundColor.color ) {
			detectColors(
				subMenuElement,
				setDetectedOverlayColor,
				setDetectedOverlayBackgroundColor
			);
		}
	}, [ overlayTextColor.color, overlayBackgroundColor.color, navRef ] );
	const colorGradientSettings = useMultipleOriginColorsAndGradients();
	if ( ! colorGradientSettings.hasColorsOrGradients ) {
		return null;
	}

	const colorSettings: NavigationColorSetting[] = [
		{
			colorValue: textColor.color,
			label: __( 'Text' ),
			onColorChange: setTextColor,
			resetAllFilter: () => setTextColor(),
			clearable: true,
			enableAlpha: true,
		},
		{
			colorValue: backgroundColor.color,
			label: __( 'Background' ),
			onColorChange: setBackgroundColor,
			resetAllFilter: () => setBackgroundColor(),
			clearable: true,
			enableAlpha: true,
		},
	];

	// Only show overlay controls when not in an overlay template.
	colorSettings.push(
		{
			colorValue: overlayTextColor.color,
			label:
				hasCustomOverlay || isWithinOverlay
					? __( 'Submenu text' )
					: __( 'Submenu & overlay text' ),
			onColorChange: setOverlayTextColor,
			resetAllFilter: () => setOverlayTextColor(),
			clearable: true,
			enableAlpha: true,
		},
		{
			colorValue: overlayBackgroundColor.color,
			label:
				hasCustomOverlay || isWithinOverlay
					? __( 'Submenu background' )
					: __( 'Submenu & overlay background' ),
			onColorChange: setOverlayBackgroundColor,
			resetAllFilter: () => setOverlayBackgroundColor(),
			clearable: true,
			enableAlpha: true,
		}
	);

	return (
		<>
			<ColorGradientSettingsDropdown
				__experimentalIsRenderedInSidebar
				settings={ colorSettings }
				panelId={ clientId }
				{ ...colorGradientSettings }
				gradients={ [] }
				disableCustomGradients
			/>
			<ContrastChecker
				backgroundColor={ detectedBackgroundColor }
				textColor={ detectedColor }
			/>
			<ContrastChecker
				backgroundColor={ detectedOverlayBackgroundColor }
				textColor={ detectedOverlayColor }
			/>
		</>
	);
}

function Navigation( {
	attributes,
	setAttributes,
	clientId,
	name,
	isSelected,
	className,
	backgroundColor,
	setBackgroundColor,
	textColor,
	setTextColor,
	overlayBackgroundColor,
	setOverlayBackgroundColor,
	overlayTextColor,
	setOverlayTextColor,

	// These props are used by the navigation editor to override specific
	// navigation block settings.
	customPlaceholder: CustomPlaceholder = null,
	__unstableLayoutClassNames: layoutClassNames,
}: NavigationEditProps ) {
	const {
		submenuVisibility,
		overlayMenu,
		overlay,
		showSubmenuIcon,
		templateLock,
		layout: {
			justifyContent,
			orientation = 'horizontal',
			flexWrap = 'wrap',
		} = {},
		hasIcon,
		icon = 'handle',
	} = attributes;

	const ref = attributes.ref;
	// Without the Navigation Menu slugs experiment a `slug` is ignored, as it
	// was before slugs existed, so the block behaves exactly as it did then.
	const hasSlugReferences = isSlugReferenceEnabled();
	const slug = hasSlugReferences ? attributes.slug : undefined;
	const hasNavigationMenuReference = !! ( ref || slug );
	useLayoutCustomProperties( {
		clientId,
		layout: attributes.layout,
		style: attributes.style as UseLayoutCustomPropertiesOptions[ 'style' ],
	} );

	// Resolved here rather than where it is first read, because the recursion
	// check below has to key on the menu a reference resolves to.
	const {
		navigationMenu,
		navigationMenus,
		hasResolvedNavigationMenus,
		isNavigationMenuResolved,
		isNavigationMenuMissing,
		isNavigationMenuReadOnly,
		resolvedMenuId,
		// `undefined` until it resolves, then `true` or `false`. Checked up
		// front because it decides how menus are loaded.
		canUserCreateNavigationMenus,
	} = useNavigationMenu( ref, slug );

	// Stable, so that the effects calling it don't run again whenever the
	// reference changes. The create success effect would otherwise put the
	// block back on the menu it just created after the user picked another.
	const setNavigationMenuReference = useEvent(
		( menu?: SelectedNavigationMenu | null ) => {
			const referenceAttributes = getMenuReferenceAttributes( {
				menu,
				ref,
				slug,
				resolvedMenuId,
				preferSlug: hasSlugReferences,
			} );

			if ( referenceAttributes ) {
				setAttributes( referenceAttributes );
			}
		}
	);

	// Keyed on the menu a reference resolves to, so that an outer block
	// referencing a menu by slug and an inner block referencing the same menu
	// by ID still detect each other.
	const recursionId = `navigationMenu/${ resolvedMenuId ?? slug ?? ref }`;

	// Skip recursion check when in preview mode.
	const recursionDetected = useHasRecursion( recursionId );
	const {
		isPreviewMode,
		onNavigateToEntityRecord,
		currentTheme,
		editorDisabledResponsive,
		hasSelectedStyleState,
	} = useSelect(
		( select ) => {
			const { getSettings, hasSelectedBlockStyleState } =
				select( blockEditorStore );
			const settings = getSettings();

			return {
				isPreviewMode: settings.isPreviewMode,
				onNavigateToEntityRecord: settings?.onNavigateToEntityRecord,
				// Needed to construct the template part ID for the overlay preview.
				currentTheme: select( coreStore ).getCurrentTheme()?.stylesheet,
				// When editing a navigation post directly in an isolated editor,
				// always show navigation expanded (no hamburger) so users can see
				// and interact with all menu items.
				editorDisabledResponsive:
					!! settings?.[ isNavigationPostEditorKey ],
				hasSelectedStyleState: hasSelectedBlockStyleState( clientId ),
			};
		},
		[ clientId ]
	);
	const hasAlreadyRendered = isPreviewMode ? false : recursionDetected;

	const blockEditingMode = useBlockEditingMode();

	const [ showNavigationMenuStatusNotice, hideNavigationMenuStatusNotice ] =
		useNavigationNotice( {
			name: 'block-library/core/navigation/status',
		} );

	const [ showClassicMenuConversionNotice, hideClassicMenuConversionNotice ] =
		useNavigationNotice( {
			name: 'block-library/core/navigation/classic-menu-conversion',
		} );

	const [
		showNavigationMenuPermissionsNotice,
		hideNavigationMenuPermissionsNotice,
	] = useNavigationNotice( {
		name: 'block-library/core/navigation/permissions/update',
	} );

	const {
		create: createNavigationMenu,
		status: createNavigationMenuStatus,
		error: createNavigationMenuError,
		value: createNavigationMenuPost,
		isPending: isCreatingNavigationMenu,
		isSuccess: createNavigationMenuIsSuccess,
		isError: createNavigationMenuIsError,
	} = useCreateNavigationMenu( clientId );

	// A block whose slug matches no menu creates the missing menu under that
	// slug, however the menu is created, so the existing reference resolves
	// without being edited. A slug that already resolves is left to its menu,
	// since WordPress would suffix a second menu holding it on publish. Any
	// other new menu gets a slug of its own for the block to reference.
	const slugForNewMenu = slug && isNavigationMenuMissing ? slug : undefined;
	const createNavigationMenuForBlock: CreateNavigationMenuFn = useEvent(
		( title, blocks, postStatus, options = {} ) =>
			createNavigationMenu( title, blocks, postStatus, {
				slug: slugForNewMenu,
				assignUniqueSlug: hasSlugReferences && ! slugForNewMenu,
				...options,
			} )
	);

	const createUntitledEmptyNavigationMenu = async () => {
		await createNavigationMenuForBlock( '', [] );
	};

	const { hasUncontrolledInnerBlocks, isInnerBlockSelected, innerBlocks } =
		useInnerBlocks( clientId );

	const {
		replaceInnerBlocks,
		selectBlock,
		__unstableMarkNextChangeAsNotPersistent,
	} = useDispatch( blockEditorStore );

	// Reset submenuVisibility to default if orientation changes to horizontal
	// while "always" is selected, but only when the Navigation block or one
	// of its inner blocks is being edited. Rendering related template parts
	// should not mark them dirty.
	useEffect( () => {
		if ( orientation === 'horizontal' && submenuVisibility === 'always' ) {
			__unstableMarkNextChangeAsNotPersistent();
			setAttributes( {
				submenuVisibility: 'hover',
				showSubmenuIcon: true,
			} );
		}
	}, [
		orientation,
		submenuVisibility,
		setAttributes,
		__unstableMarkNextChangeAsNotPersistent,
	] );

	// Use a ref to store whether we've confirmed a page-list has submenus.
	// Once confirmed, we don't need to keep checking the page-list blocks.
	const hasPageListWithSubmenuRef = useRef( false );

	// Check for submenus using getBlocks to include controlled innerBlocks
	const hasSubmenus = useSelect(
		( select ) => {
			// First check for navigation-submenu (fast, no selector needed)
			const hasNavigationSubmenu = innerBlocks.some(
				( block ) => block.name === 'core/navigation-submenu'
			);
			if ( hasNavigationSubmenu ) {
				return true;
			}

			// Only check page-list if we didn't find a submenu already
			const pageList = innerBlocks.find(
				( block ) => block.name === 'core/page-list'
			);
			if ( ! pageList ) {
				hasPageListWithSubmenuRef.current = false;
				return false;
			}

			// If we've already confirmed page-list has submenus, return early
			if ( hasPageListWithSubmenuRef.current ) {
				return true;
			}

			// Check if the page-list has controlled innerBlocks
			const { getBlocks } = select( blockEditorStore );
			const pageListBlocks = getBlocks( pageList.clientId );
			if ( pageListBlocks.length > 0 ) {
				hasPageListWithSubmenuRef.current = true;
				return true;
			}

			// No pageList returned with confirmed submenus, so assume it will not have submenus
			return false;
		},
		[ innerBlocks ]
	);

	// Check if any overlay template parts exist
	const { records: overlayTemplateParts } =
		useEntityRecords< TemplatePartRecord >(
			'postType',
			'wp_template_part',
			{
				per_page: -1,
			}
		);
	const hasOverlays =
		overlayTemplateParts?.some(
			( templatePart ) =>
				templatePart.area === NAVIGATION_OVERLAY_TEMPLATE_PART_AREA
		) ?? false;

	const [ isResponsiveMenuOpen, setResponsiveMenuVisibility ] =
		useState( false );

	const [ overlayMenuPreview, setOverlayMenuPreview ] = useState( false );

	// Each permission is `undefined` until it resolves, then `true` or `false`.
	// The block only uses them while it or its inner blocks are selected, so
	// skip the requests until then.
	const isBlockOrInnerBlockSelected = isSelected || isInnerBlockSelected;
	const { canUserUpdateNavigationMenu, canUserDeleteNavigationMenu } =
		useSelect(
			( select ) => {
				if ( ! isBlockOrInnerBlockSelected || ! resolvedMenuId ) {
					return {};
				}

				const { canUser } = select( coreStore );
				const resource = {
					kind: 'postType',
					name: 'wp_navigation',
					id: resolvedMenuId,
				};
				return {
					canUserUpdateNavigationMenu: canUser( 'update', resource ),
					canUserDeleteNavigationMenu: canUser( 'delete', resource ),
				};
			},
			[ resolvedMenuId, isBlockOrInnerBlockSelected ]
		);

	// Preload classic menus only when the user can import one.
	const { records: classicMenus } = useEntityRecords< ClassicMenuRecord >(
		'root',
		'menu',
		{
			per_page: -1,
			context: 'view',
		},
		{ enabled: !! canUserCreateNavigationMenus }
	);

	const {
		convert: convertClassicMenu,
		status: classicMenuConversionStatus,
		error: classicMenuConversionError,
	} = useConvertClassicToBlockMenu( createNavigationMenuForBlock );

	const isConvertingClassicMenu =
		classicMenuConversionStatus === CLASSIC_MENU_CONVERSION_PENDING;

	const handleUpdateMenu = useCallback(
		(
			menu?: SelectedNavigationMenu | null,
			options = { focusNavigationBlock: false }
		) => {
			const { focusNavigationBlock } = options;
			setNavigationMenuReference( menu );
			if ( focusNavigationBlock ) {
				selectBlock( clientId );
			}
		},
		[ selectBlock, clientId, setNavigationMenuReference ]
	);

	const isEntityAvailable =
		! isNavigationMenuMissing && isNavigationMenuResolved;

	// If the block has inner blocks, but no menu id, then these blocks are either:
	// - inserted via a pattern.
	// - inserted directly via Code View (or otherwise).
	// - from an older version of navigation block added before the block used a wp_navigation entity.
	// Consider this state as 'unsaved' and offer an uncontrolled version of inner blocks,
	// that automatically saves the menu as an entity when changes are made to the inner blocks.
	const hasUnsavedBlocks = hasUncontrolledInnerBlocks && ! isEntityAvailable;

	const navigationFallbackId = useSelect(
		( select ) => {
			if (
				hasNavigationMenuReference ||
				hasUnsavedBlocks ||
				canUserCreateNavigationMenus === undefined
			) {
				return null;
			}

			// The fallback endpoint can create a menu, so it requires the
			// permission to create menus.
			if ( canUserCreateNavigationMenus ) {
				const { getNavigationFallbackId } = unlock(
					select( coreStore )
				);
				return getNavigationFallbackId();
			}

			// Users who cannot create menus get the most recently published
			// menu, matching the ordering used by
			// WP_Navigation_Fallback::get_most_recently_published_navigation().
			// Without permission to create menus, `navigationMenus` are the
			// published menus ordered by date, newest first.
			return navigationMenus?.[ 0 ]?.id ?? null;
		},
		[
			hasNavigationMenuReference,
			hasUnsavedBlocks,
			canUserCreateNavigationMenus,
			navigationMenus,
		]
	);

	// With slug references the fallback is referenced by slug like any other
	// menu, so its slug is looked up before the reference is set. `undefined`
	// while that is loading, and `null` when it is known there is none, which
	// leaves the fallback referenced by post ID.
	const navigationFallbackSlug = useSelect(
		( select ): string | null | undefined => {
			if ( ! hasSlugReferences || ! navigationFallbackId ) {
				return null;
			}

			const listedMenu = navigationMenus?.find(
				( menu ) => menu.id === navigationFallbackId
			);

			if ( listedMenu ) {
				return listedMenu.slug || null;
			}

			// Only a user who can create menus gets a fallback from the
			// fallback endpoint, which stores the menu it returns.
			if ( ! canUserCreateNavigationMenus ) {
				return null;
			}

			const { getEntityRecord, hasFinishedResolution } =
				select( coreStore );
			const recordArgs = [
				'postType',
				'wp_navigation',
				navigationFallbackId,
			] as const;
			const fallbackMenu = getEntityRecord( ...recordArgs ) as
				NavigationMenuRecord | undefined;

			if ( fallbackMenu ) {
				return fallbackMenu.slug || null;
			}

			return hasFinishedResolution( 'getEntityRecord', [ ...recordArgs ] )
				? null
				: undefined;
		},
		[
			hasSlugReferences,
			navigationFallbackId,
			navigationMenus,
			canUserCreateNavigationMenus,
		]
	);

	useEffect( () => {
		// If:
		// - the block already references a menu, by ref or by slug, OR
		// - there are existing (uncontrolled) inner blocks
		// ...then don't request a fallback menu.
		if (
			hasNavigationMenuReference ||
			hasUnsavedBlocks ||
			! navigationFallbackId ||
			navigationFallbackSlug === undefined
		) {
			return;
		}

		/**
		 *  This fallback displays (both in editor and on front)
		 *  The fallback should not request a save (entity dirty state)
		 *  nor to be undoable, hence why it is marked as non persistent
		 */

		__unstableMarkNextChangeAsNotPersistent();
		setNavigationMenuReference( {
			id: navigationFallbackId,
			slug: navigationFallbackSlug ?? undefined,
		} );
	}, [
		hasNavigationMenuReference,
		setNavigationMenuReference,
		hasUnsavedBlocks,
		navigationFallbackId,
		navigationFallbackSlug,
		__unstableMarkNextChangeAsNotPersistent,
	] );

	const navRef = useRef< HTMLElement | null >( null );

	// Detect if we're editing inside an overlay template part.
	const isWithinOverlay = useSelect( () => isWithinNavigationOverlay(), [] );

	// Use div wrapper if this navigation block is within an overlay template part.
	// Otherwise, use nav as the standard HTML5 tag.
	const TagName = isWithinOverlay ? 'div' : 'nav';

	// "placeholder" shown if:
	// - there is no ref or slug attribute pointing to a Navigation Post.
	// - there is no classic menu conversion process in progress.
	// - there is no menu creation process in progress.
	// - there are no uncontrolled blocks.
	const isPlaceholder =
		! hasNavigationMenuReference &&
		! isCreatingNavigationMenu &&
		! isConvertingClassicMenu &&
		hasResolvedNavigationMenus &&
		classicMenus?.length === 0 &&
		! hasUncontrolledInnerBlocks;

	// "loading" state:
	// - there is a menu creation process in progress.
	// - there is a classic menu conversion process in progress.
	// OR:
	// - there is a ref or slug attribute pointing to a Navigation Post
	// - the Navigation Post isn't available (hasn't resolved) yet.
	const isLoading =
		! hasResolvedNavigationMenus ||
		isCreatingNavigationMenu ||
		isConvertingClassicMenu ||
		!! (
			hasNavigationMenuReference &&
			! isEntityAvailable &&
			! isConvertingClassicMenu
		);

	const textDecoration = attributes.style?.typography?.textDecoration;

	const hasBlockOverlay = useSelect(
		( select ) =>
			select( blockEditorStore ).__unstableHasActiveBlockOverlayActive(
				clientId
			),
		[ clientId ]
	);

	// Configure navigation blocks in overlay templates.
	const hasSetOverlayDefault = useRef( false );
	useEffect( () => {
		if ( ! isWithinOverlay ) {
			return;
		}

		// Prevent nested overlays.
		if ( overlayMenu !== 'never' ) {
			setAttributes( { overlayMenu: 'never' } );
		}

		// Set vertical orientation and always-open submenus for new blocks.
		if ( ! hasSetOverlayDefault.current && ! hasNavigationMenuReference ) {
			hasSetOverlayDefault.current = true;
			setAttributes( {
				submenuVisibility: 'always',
				layout: {
					...(
						getBlockSupport( name!, 'layout' ) as
							NavigationLayoutSupportConfig | undefined
					 )?.default,
					...attributes.layout,
					orientation: 'vertical',
				},
				showSubmenuIcon: false,
			} );
		}
	}, [
		attributes.layout,
		hasNavigationMenuReference,
		isWithinOverlay,
		name,
		overlayMenu,
		setAttributes,
	] );

	const isResponsive = 'never' !== overlayMenu && ! editorDisabledResponsive;

	const blockProps = useBlockProps( {
		ref: navRef,
		className: clsx(
			className,
			{
				'items-justified-right': justifyContent === 'right',
				'items-justified-space-between':
					justifyContent === 'space-between',
				'items-justified-space-around':
					justifyContent === 'space-around',
				'items-justified-space-evenly':
					justifyContent === 'space-evenly',
				'items-justified-left': justifyContent === 'left',
				'items-justified-center': justifyContent === 'center',
				'is-vertical': orientation === 'vertical',
				'no-wrap': flexWrap === 'nowrap',
				'is-responsive': isResponsive,
				'has-text-color': !! textColor.color || !! textColor?.class,
				[ getColorClassName( 'color', textColor?.slug ) as string ]:
					!! textColor?.slug,
				'has-background':
					!! backgroundColor.color || backgroundColor.class,
				[ getColorClassName(
					'background-color',
					backgroundColor?.slug
				) as string ]: !! backgroundColor?.slug,
				[ `has-text-decoration-${ textDecoration }` ]: textDecoration,
				'block-editor-block-content-overlay': hasBlockOverlay,
			},
			layoutClassNames
		),
		style: {
			color: ( ! textColor?.slug && textColor?.color ) as
				string | undefined,
			backgroundColor: ( ! backgroundColor?.slug &&
				backgroundColor?.color ) as string | undefined,
		},
	} );

	const onSelectClassicMenu = async ( classicMenu: ClassicMenuRecord ) => {
		return convertClassicMenu( classicMenu.id, classicMenu.name, 'draft' );
	};

	const onSelectNavigationMenu = ( menuId: number ) => {
		handleUpdateMenu(
			navigationMenus?.find( ( menu ) => menu.id === menuId ) ?? {
				id: menuId,
			}
		);
	};

	useEffect( () => {
		hideNavigationMenuStatusNotice();

		if ( isCreatingNavigationMenu ) {
			speak( __( `Creating Navigation Menu.` ) );
		}

		if ( createNavigationMenuIsSuccess ) {
			handleUpdateMenu( createNavigationMenuPost, {
				focusNavigationBlock: true,
			} );

			showNavigationMenuStatusNotice(
				__( `Navigation Menu successfully created.` )
			);
		}

		if ( createNavigationMenuIsError ) {
			showNavigationMenuStatusNotice(
				__( 'Failed to create Navigation Menu.' )
			);
		}
	}, [
		createNavigationMenuStatus,
		createNavigationMenuError,
		createNavigationMenuPost,
		createNavigationMenuIsError,
		createNavigationMenuIsSuccess,
		isCreatingNavigationMenu,
		handleUpdateMenu,
		hideNavigationMenuStatusNotice,
		showNavigationMenuStatusNotice,
	] );

	useEffect( () => {
		hideClassicMenuConversionNotice();
		if ( classicMenuConversionStatus === CLASSIC_MENU_CONVERSION_PENDING ) {
			speak( __( 'Classic menu importing.' ) );
		}

		if ( classicMenuConversionStatus === CLASSIC_MENU_CONVERSION_SUCCESS ) {
			showClassicMenuConversionNotice(
				__( 'Classic menu imported successfully.' )
			);
			handleUpdateMenu( createNavigationMenuPost, {
				focusNavigationBlock: true,
			} );
		}

		if ( classicMenuConversionStatus === CLASSIC_MENU_CONVERSION_ERROR ) {
			showClassicMenuConversionNotice(
				__( 'Classic menu import failed.' )
			);
		}
	}, [
		classicMenuConversionStatus,
		classicMenuConversionError,
		hideClassicMenuConversionNotice,
		showClassicMenuConversionNotice,
		createNavigationMenuPost,
		handleUpdateMenu,
	] );

	// Tell users on the canvas when they can't edit the menu, so they don't
	// need the block inspector open to find out.
	const permissionNotice = getPermissionNotice( {
		ref: resolvedMenuId,
		hasMenuReference: hasNavigationMenuReference,
		isNavigationMenuReadOnly,
		canUserCreateNavigationMenus,
	} );
	useEffect( () => {
		if ( ! isSelected && ! isInnerBlockSelected ) {
			hideNavigationMenuPermissionsNotice();
			return;
		}

		if ( permissionNotice ) {
			showNavigationMenuPermissionsNotice( permissionNotice );
		}
	}, [
		isSelected,
		isInnerBlockSelected,
		permissionNotice,
		hideNavigationMenuPermissionsNotice,
		showNavigationMenuPermissionsNotice,
	] );

	const hasManagePermissions =
		canUserCreateNavigationMenus || canUserUpdateNavigationMenu;

	const overlayMenuPreviewClasses = clsx(
		'wp-block-navigation__overlay-menu-preview',
		{ open: overlayMenuPreview }
	);

	const submenuAccessibilityNotice =
		! showSubmenuIcon &&
		submenuVisibility !== 'click' &&
		submenuVisibility !== 'always'
			? __(
					'The current menu options offer reduced accessibility for users and are not recommended. Enabling either "Open on Click" or "Show arrow" offers enhanced accessibility by allowing keyboard users to browse submenus selectively.'
				)
			: '';

	const isFirstRender = useRef( true ); // Don't speak on first render.
	useEffect( () => {
		if ( ! isFirstRender.current && submenuAccessibilityNotice ) {
			speak( submenuAccessibilityNotice );
		}
		isFirstRender.current = false;
	}, [ submenuAccessibilityNotice ] );

	const overlayMenuPreviewId = useInstanceId(
		OverlayMenuPreview,
		`overlay-menu-preview`
	);

	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	const stylingInspectorControls = (
		<>
			<InspectorControls>
				{ hasSubmenus && (
					<ToolsPanel
						label={ __( 'Display' ) }
						resetAll={ () => {
							setAttributes( {
								showSubmenuIcon: true,
								submenuVisibility: 'hover',
								overlayMenu: 'mobile',
								hasIcon: true,
								icon: 'handle',
							} );
						} }
						dropdownMenuProps={ dropdownMenuProps }
					>
						{ hasSubmenus && (
							<>
								<h3 className="wp-block-navigation__submenu-header">
									{ __( 'Submenus' ) }
								</h3>
								<ToolsPanelItem
									hasValue={ () =>
										submenuVisibility !== 'hover'
									}
									label={ __( 'Submenu Visibility' ) }
									onDeselect={ () =>
										setAttributes( {
											submenuVisibility: 'hover',
										} )
									}
									isShownByDefault
								>
									<ToggleGroupControl
										label={ __( 'Submenu Visibility' ) }
										value={ submenuVisibility }
										onChange={ ( value ) => {
											const newAttributes: Partial< NavigationMenuBlockAttributes > =
												{
													submenuVisibility:
														value as string,
												};
											const prevSubmenuVisibility =
												submenuVisibility;
											// If "always" is selected, hide the arrow because the formatting is broken for it when using center alignment.
											if ( value === 'always' ) {
												newAttributes.showSubmenuIcon = false;
											} else if (
												value === 'click' ||
												prevSubmenuVisibility ===
													'always'
											) {
												// When switching to "click" or away from "always", show the arrow
												newAttributes.showSubmenuIcon = true;
											}

											setAttributes( newAttributes );
										} }
										isBlock
									>
										<ToggleGroupControlOption
											value="hover"
											label={ __( 'Hover' ) }
										/>
										<ToggleGroupControlOption
											value="click"
											label={ __( 'Click' ) }
										/>
										{ orientation === 'vertical' && (
											<ToggleGroupControlOption
												value="always"
												label={ __( 'Always' ) }
											/>
										) }
									</ToggleGroupControl>
								</ToolsPanelItem>

								<ToolsPanelItem
									hasValue={ () => ! showSubmenuIcon }
									label={ __( 'Show arrow' ) }
									onDeselect={ () =>
										setAttributes( {
											showSubmenuIcon: true,
										} )
									}
									// @ts-expect-error -- ToolsPanelItem props type does not include isDisabled.
									isDisabled={
										submenuVisibility === 'click' ||
										submenuVisibility === 'always'
									}
									isShownByDefault
								>
									<ToggleControl
										checked={ showSubmenuIcon }
										onChange={ ( value ) => {
											setAttributes( {
												showSubmenuIcon: value,
											} );
										} }
										disabled={
											submenuVisibility === 'click' ||
											submenuVisibility === 'always'
										}
										label={ __( 'Show arrow' ) }
									/>
								</ToolsPanelItem>

								{ submenuAccessibilityNotice && (
									<WCNotice
										spokenMessage={ null }
										status="warning"
										isDismissible={ false }
										className="wp-block-navigation__submenu-accessibility-notice"
									>
										{ submenuAccessibilityNotice }
									</WCNotice>
								) }
							</>
						) }
					</ToolsPanel>
				) }
			</InspectorControls>
			{ ! isWithinOverlay && (
				<InspectorControls>
					<OverlayPanel
						overlayMenu={ overlayMenu }
						overlay={ overlay }
						setAttributes={ setAttributes }
						onNavigateToEntityRecord={ onNavigateToEntityRecord }
						overlayMenuPreview={ overlayMenuPreview }
						setOverlayMenuPreview={ setOverlayMenuPreview }
						hasIcon={ hasIcon }
						icon={ icon }
						overlayMenuPreviewClasses={ overlayMenuPreviewClasses }
						overlayMenuPreviewId={ overlayMenuPreviewId }
						isResponsive={ isResponsive }
						currentTheme={ currentTheme }
						hasOverlays={ hasOverlays }
					/>
				</InspectorControls>
			) }
			{ ! hasSelectedStyleState && (
				<InspectorControls group="color">
					{ /*
					 * Avoid useMultipleOriginColorsAndGradients and detectColors
					 * on block mount. InspectorControls only mounts this component
					 * when the block is selected.
					 * */ }
					<ColorTools
						textColor={ textColor }
						setTextColor={ setTextColor }
						backgroundColor={ backgroundColor }
						setBackgroundColor={ setBackgroundColor }
						overlayTextColor={ overlayTextColor }
						setOverlayTextColor={ setOverlayTextColor }
						overlayBackgroundColor={ overlayBackgroundColor }
						setOverlayBackgroundColor={ setOverlayBackgroundColor }
						clientId={ clientId }
						navRef={ navRef }
						hasCustomOverlay={ !! overlay }
					/>
				</InspectorControls>
			) }
		</>
	);

	const accessibleDescriptionId = `${ clientId }-desc`;
	const isHiddenByDefault = 'always' === overlayMenu;
	const navigationMenuDeleteControl = canUserDeleteNavigationMenu && (
		<NavigationMenuDeleteControl
			onDelete={ () => {
				replaceInnerBlocks( clientId, [] );
				showNavigationMenuStatusNotice(
					__( 'Navigation Menu successfully deleted.' )
				);
			} }
		/>
	);

	const isManageMenusButtonDisabled =
		! hasManagePermissions || ! hasResolvedNavigationMenus;

	if ( hasUnsavedBlocks && ! isCreatingNavigationMenu ) {
		return (
			<>
				<MenuInspectorControls
					clientId={ clientId }
					currentMenuId={ resolvedMenuId }
					isNavigationMenuMissing={
						hasNavigationMenuReference && isNavigationMenuMissing
					}
					isManageMenusButtonDisabled={ isManageMenusButtonDisabled }
					onCreateNew={ createUntitledEmptyNavigationMenu }
					onSelectClassicMenu={ onSelectClassicMenu }
					onSelectNavigationMenu={ onSelectNavigationMenu }
					isLoading={ isLoading }
					blockEditingMode={ blockEditingMode }
				/>
				{ blockEditingMode === 'default' && stylingInspectorControls }
				<TagName
					{ ...blockProps }
					aria-describedby={
						! isPlaceholder ? accessibleDescriptionId : undefined
					}
				>
					<AccessibleDescription id={ accessibleDescriptionId }>
						{ __( 'Unsaved Navigation Menu.' ) }
					</AccessibleDescription>
					<ResponsiveWrapper
						id={ clientId }
						onToggle={ setResponsiveMenuVisibility }
						isOpen={ isResponsiveMenuOpen }
						hasIcon={ hasIcon }
						icon={ icon }
						isResponsive={ isResponsive }
						isHiddenByDefault={ isHiddenByDefault }
						overlayBackgroundColor={ overlayBackgroundColor }
						overlayTextColor={ overlayTextColor }
						overlay={ overlay }
						onNavigateToEntityRecord={ onNavigateToEntityRecord }
					>
						<UnsavedInnerBlocks
							createNavigationMenu={
								createNavigationMenuForBlock
							}
							blocks={ innerBlocks }
							hasSelection={ isSelected || isInnerBlockSelected }
						/>
					</ResponsiveWrapper>
				</TagName>
			</>
		);
	}

	// Show a warning if the selected menu is no longer available.
	// TODO - the user should be able to select a new one?
	if ( hasNavigationMenuReference && isNavigationMenuMissing ) {
		return (
			<>
				<MenuInspectorControls
					clientId={ clientId }
					currentMenuId={ resolvedMenuId }
					isNavigationMenuMissing={
						hasNavigationMenuReference && isNavigationMenuMissing
					}
					isManageMenusButtonDisabled={ isManageMenusButtonDisabled }
					onCreateNew={ createUntitledEmptyNavigationMenu }
					onSelectClassicMenu={ onSelectClassicMenu }
					onSelectNavigationMenu={ onSelectNavigationMenu }
					isLoading={ isLoading }
					blockEditingMode={ blockEditingMode }
				/>
				<TagName { ...blockProps }>
					<DeletedNavigationWarning
						onCreateNew={ createUntitledEmptyNavigationMenu }
						canCreate={ canUserCreateNavigationMenus }
					/>
				</TagName>
			</>
		);
	}

	if ( isEntityAvailable && hasAlreadyRendered ) {
		return (
			<div { ...blockProps }>
				<Warning>
					{ __( 'Block cannot be rendered inside itself.' ) }
				</Warning>
			</div>
		);
	}

	const PlaceholderComponent = CustomPlaceholder
		? CustomPlaceholder
		: Placeholder;

	/**
	 * Historically the navigation block has supported custom placeholders.
	 * Even though the current UX tries as hard as possible not to
	 * end up in a placeholder state, the block continues to support
	 * this extensibility point, via a CustomPlaceholder.
	 * When CustomPlaceholder is present it becomes the default fallback
	 * for an empty navigation block, instead of the default fallbacks.
	 *
	 */

	if ( isPlaceholder && CustomPlaceholder ) {
		return (
			<TagName { ...blockProps }>
				<PlaceholderComponent
					isSelected={ isSelected }
					currentMenuId={ resolvedMenuId }
					clientId={ clientId }
					canUserCreateNavigationMenus={
						canUserCreateNavigationMenus
					}
					isResolvingCanUserCreateNavigationMenus={
						canUserCreateNavigationMenus === undefined
					}
					onSelectNavigationMenu={ onSelectNavigationMenu }
					onSelectClassicMenu={ onSelectClassicMenu }
					onCreateEmpty={ createUntitledEmptyNavigationMenu }
				/>
			</TagName>
		);
	}

	return (
		<>
			<MenuInspectorControls
				clientId={ clientId }
				currentMenuId={ resolvedMenuId }
				isNavigationMenuMissing={
					hasNavigationMenuReference && isNavigationMenuMissing
				}
				isManageMenusButtonDisabled={ isManageMenusButtonDisabled }
				onCreateNew={ createUntitledEmptyNavigationMenu }
				onSelectClassicMenu={ onSelectClassicMenu }
				onSelectNavigationMenu={ onSelectNavigationMenu }
				isLoading={ isLoading }
				blockEditingMode={ blockEditingMode }
			/>
			{ blockEditingMode === 'default' && stylingInspectorControls }
			<EntityProvider
				kind="postType"
				type="wp_navigation"
				id={ resolvedMenuId }
			>
				<RecursionProvider uniqueId={ recursionId }>
					{ blockEditingMode === 'contentOnly' &&
						! isNavigationMenuReadOnly &&
						isEntityAvailable && (
							<NavigationAddPageButton clientId={ clientId } />
						) }
					{ blockEditingMode === 'default' && isEntityAvailable && (
						<InspectorControls group="advanced">
							{ canUserUpdateNavigationMenu &&
							isSlugReferenceEnabled() ? (
								<NavigationMenuDetailsControl
									navigationMenus={ navigationMenus }
									onSlugChange={
										slug
											? ( newSlug ) =>
													setAttributes( {
														slug: newSlug,
													} )
											: undefined
									}
								>
									{ navigationMenuDeleteControl }
								</NavigationMenuDetailsControl>
							) : (
								<>
									{ canUserUpdateNavigationMenu && (
										<NavigationMenuNameControl />
									) }
									{ navigationMenuDeleteControl }
								</>
							) }
							<ManageMenusButton
								disabled={ isManageMenusButtonDisabled }
								className="wp-block-navigation-manage-menus-button"
							/>
						</InspectorControls>
					) }

					<TagName
						{ ...blockProps }
						aria-describedby={
							! isPlaceholder && ! isLoading
								? accessibleDescriptionId
								: undefined
						}
					>
						{ isLoading && ! isHiddenByDefault && (
							<div className="wp-block-navigation__loading-indicator-container">
								<WCSpinner className="wp-block-navigation__loading-indicator" />
							</div>
						) }

						{ ( ! isLoading || isHiddenByDefault ) && (
							<>
								<AccessibleMenuDescription
									id={ accessibleDescriptionId }
									menuTitle={ navigationMenu?.title }
								/>
								<ResponsiveWrapper
									id={ clientId }
									onToggle={ setResponsiveMenuVisibility }
									hasIcon={ hasIcon }
									icon={ icon }
									isOpen={ isResponsiveMenuOpen }
									isResponsive={ isResponsive }
									isHiddenByDefault={ isHiddenByDefault }
									overlayBackgroundColor={
										overlayBackgroundColor
									}
									overlayTextColor={ overlayTextColor }
									overlay={ overlay }
									onNavigateToEntityRecord={
										onNavigateToEntityRecord
									}
								>
									{ isEntityAvailable &&
										! isNavigationMenuReadOnly && (
											<NavigationInnerBlocks
												clientId={ clientId }
												hasCustomPlaceholder={
													!! CustomPlaceholder
												}
												templateLock={ templateLock }
												orientation={
													orientation as
														| 'horizontal'
														| 'vertical'
												}
											/>
										) }
									{ isEntityAvailable &&
										isNavigationMenuReadOnly && (
											<ReadOnlyNavigationInnerBlocks
												attributes={ attributes }
											/>
										) }
								</ResponsiveWrapper>
							</>
						) }
					</TagName>
				</RecursionProvider>
			</EntityProvider>
		</>
	);
}

export default withColors(
	{ textColor: 'color' },
	{ backgroundColor: 'color' },
	{ overlayBackgroundColor: 'color' },
	{ overlayTextColor: 'color' }
)(
	Navigation as unknown as ComponentType< Record< string, unknown > >
) as unknown as ComponentType<
	BlockEditProps< NavigationMenuBlockAttributes >
>;
