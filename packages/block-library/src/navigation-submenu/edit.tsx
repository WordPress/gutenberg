import clsx from 'clsx';
import { useSelect, useDispatch } from '@wordpress/data';
import {
	Button as WCButton,
	ToolbarButton,
	ToolbarGroup,
} from '@wordpress/components';
import { Stack, Text } from '@wordpress/ui';
import { displayShortcut, isKeyboardEvent } from '@wordpress/keycodes';
import { __ } from '@wordpress/i18n';
import {
	BlockControls,
	InnerBlocks,
	InspectorControls,
	useInnerBlocksProps,
	RichText,
	useBlockProps,
	useBlockEditingMode,
	store as blockEditorStore,
	getColorClassName,
	__experimentalGetShadowClassesAndStyles as getShadowClassesAndStyles,
} from '@wordpress/block-editor';
import { isURL, prependHTTP } from '@wordpress/url';
import { useState, useEffect, useRef } from '@wordpress/element';
import type { KeyboardEvent, MouseEvent } from 'react';
import { link as linkIcon, removeSubmenu } from '@wordpress/icons';
import { speak } from '@wordpress/a11y';
import { createBlock } from '@wordpress/blocks';
import { useMergeRefs, usePrevious } from '@wordpress/compose';
import { ItemSubmenuIcon } from './icons';
import {
	Controls,
	LinkUI,
	useEntityBinding,
	useHandleLinkChange,
	useIsInvalidLink,
	InvalidDraftDisplay,
	useEnableLinkStatusValidation,
	useIsDraggingWithin,
	selectLabelText,
} from '../navigation-link/shared';
import {
	getColors,
	getNavigationChildBlockProps,
} from '../navigation/edit/utils';
import { DEFAULT_BLOCK } from '../navigation/constants';
import isNavigationMenuEditingEnabled from '../navigation/menu-list-view/is-enabled';
import isLabelOnlySubmenu from './is-label-only';
import type { NavigationSubmenuEditProps } from './types';

const ALLOWED_BLOCKS = [
	'core/navigation-link',
	'core/navigation-submenu',
	'core/page-list',
	'core/loginout',
];

export default function NavigationSubmenuEdit( {
	attributes,
	isSelected,
	setAttributes,
	mergeBlocks,
	onReplace,
	context,
	clientId,
}: NavigationSubmenuEditProps ) {
	const { label, url, description, kind, type, id } = attributes;

	const { showSubmenuIcon, maxNestingLevel, submenuVisibility } = context;
	const blockEditingMode = useBlockEditingMode();

	// A sub menu with a label and no link (#86936) only opens its items, so
	// it is rendered as a button, as on the front end.
	const isMenuEditingEnabled = isNavigationMenuEditingEnabled();
	const isLabelOnly =
		isMenuEditingEnabled && !! label && isLabelOnlySubmenu( attributes );

	// Force click-only behavior in contentOnly mode to prevent hover dropdowns
	const openSubmenusOnClick =
		blockEditingMode !== 'default' ? true : submenuVisibility === 'click';

	// URL binding logic
	const { hasUrlBinding, isBoundEntityAvailable, entityRecord } =
		useEntityBinding( {
			clientId,
			attributes,
		} );

	const handleLinkChange = useHandleLinkChange( {
		clientId,
		attributes,
		setAttributes,
		allowTextUpdate: true,
	} );

	const { __unstableMarkNextChangeAsNotPersistent, replaceBlocks } =
		useDispatch( blockEditorStore );
	const [ isLinkOpen, setIsLinkOpen ] = useState( false );
	const [ isAddingLink, setIsAddingLink ] = useState( false );
	// Use internal state instead of a ref to make sure that the component
	// re-renders when the popover's anchor updates.
	const [ popoverAnchor, setPopoverAnchor ] = useState< HTMLElement | null >(
		null
	);
	const listItemRef = useRef< HTMLDivElement | null >( null );
	const isDraggingWithin = useIsDraggingWithin( listItemRef );
	const itemLabelPlaceholder = __( 'Add text…' );
	const ref = useRef< HTMLElement | null >( null );

	const {
		parentCount,
		isParentOfSelectedBlock,
		hasChildren,
		selectedBlockHasChildren,
		onlyDescendantIsEmptyLink,
	} = useSelect(
		( select ) => {
			const {
				hasSelectedInnerBlock,
				getSelectedBlockClientId,
				getBlockParentsByBlockName,
				getBlock,
				getBlockCount,
				getBlockOrder,
			} = select( blockEditorStore );

			let _onlyDescendantIsEmptyLink: boolean | undefined;

			const selectedBlockId = getSelectedBlockClientId();

			const selectedBlockChildren = getBlockOrder( selectedBlockId! );

			// Check for a single descendant in the submenu. If that block
			// is a link block in a "placeholder" state with no label then
			// we can consider as an "empty" link.
			if ( selectedBlockChildren?.length === 1 ) {
				const singleBlock = getBlock( selectedBlockChildren[ 0 ] );

				_onlyDescendantIsEmptyLink =
					singleBlock?.name === 'core/navigation-link' &&
					! singleBlock?.attributes?.label;
			}

			return {
				parentCount: getBlockParentsByBlockName(
					clientId,
					'core/navigation-submenu'
				).length,
				isParentOfSelectedBlock: hasSelectedInnerBlock(
					clientId,
					true
				),
				hasChildren: !! getBlockCount( clientId ),
				selectedBlockHasChildren: !! selectedBlockChildren?.length,
				onlyDescendantIsEmptyLink: _onlyDescendantIsEmptyLink,
			};
		},
		[ clientId ]
	);

	const validateLinkStatus = useEnableLinkStatusValidation( clientId );

	const prevHasChildren = usePrevious( hasChildren );

	// Check if the submenu's parent link is invalid or draft
	const [ isInvalid, isDraft ] = useIsInvalidLink(
		kind,
		type,
		id,
		validateLinkStatus
	);

	// Show the LinkControl on mount if the URL is empty
	// ( When adding a new menu item)
	// This can't be done in the useState call because it conflicts
	// with the autofocus behavior of the BlockListBlock component.
	useEffect( () => {
		if ( ! openSubmenusOnClick && ! url && ! isLabelOnly ) {
			setIsLinkOpen( true );
		}
	}, [] );

	/**
	 * The hook shouldn't be necessary but due to a focus loss happening
	 * when selecting a suggestion in the link popover, we force close on block unselection.
	 */
	if ( ! isSelected && isLinkOpen ) {
		setIsLinkOpen( false );
	}

	// If the LinkControl popover is open and the URL has changed, close the LinkControl and focus the label text.
	useEffect( () => {
		if ( isLinkOpen && url ) {
			// Does this look like a URL and have something TLD-ish?
			if (
				isURL( prependHTTP( label! ) ) &&
				/^.+\.[a-z]+/.test( label! )
			) {
				// Focus and select the label text.
				selectLabelText( ref );
			}
		}
	}, [ url ] );

	const {
		textColor,
		customTextColor,
		backgroundColor,
		customBackgroundColor,
	} = getColors( context, parentCount > 0 );

	function onKeyDown( event: KeyboardEvent< HTMLDivElement > ) {
		if ( isKeyboardEvent.primary( event, 'k' ) ) {
			// Required to prevent the command center from opening,
			// as it shares the CMD+K shortcut.
			// See https://github.com/WordPress/gutenberg/pull/59845.
			event.preventDefault();
			// If we don't stop propagation, this event bubbles up to the parent submenu item
			event.stopPropagation();
			setIsLinkOpen( true );
		}
	}

	const blockProps = useBlockProps( {
		ref: useMergeRefs< HTMLDivElement >( [
			setPopoverAnchor,
			listItemRef,
		] ),
		className: clsx( 'wp-block-navigation-item', {
			'is-editing': isSelected || isParentOfSelectedBlock,
			'is-dragging-within': isDraggingWithin,
			'has-link': !! url,
			'has-child': hasChildren,
			'has-text-color': !! textColor || !! customTextColor,
			[ getColorClassName( 'color', textColor ) as string ]: !! textColor,
			'has-background': !! backgroundColor || customBackgroundColor,
			[ getColorClassName(
				'background-color',
				backgroundColor
			) as string ]: !! backgroundColor,
			'open-on-click': openSubmenusOnClick || isLabelOnly,
			'is-label-only': isLabelOnly,
			'open-always': submenuVisibility === 'always',
		} ),
		style: {
			color: ( ! textColor && customTextColor ) as string | undefined,
			backgroundColor: ( ! backgroundColor && customBackgroundColor ) as
				string | undefined,
		},
		onKeyDown,
	} );

	// Always use overlay colors for submenus.
	const innerBlocksColors = getColors( context, true );

	const allowedBlocks =
		parentCount >= maxNestingLevel
			? ALLOWED_BLOCKS.filter(
					( blockName ) => blockName !== 'core/navigation-submenu'
				)
			: ALLOWED_BLOCKS;

	// Shadow serialization is skipped so the shadow lands on the dropdown, not the item.
	const shadowProps = getShadowClassesAndStyles( attributes );
	const navigationChildBlockProps =
		getNavigationChildBlockProps( innerBlocksColors );
	const submenuBlockProps = {
		...navigationChildBlockProps,
		style: {
			...navigationChildBlockProps.style,
			...shadowProps.style,
		},
	};
	const innerBlocksProps = useInnerBlocksProps( submenuBlockProps, {
		allowedBlocks,
		defaultBlock: DEFAULT_BLOCK,
		directInsert: true,

		// Ensure block toolbar is not too far removed from item
		// being edited.
		// see: https://github.com/WordPress/gutenberg/pull/34615.
		__experimentalCaptureToolbars: true,

		// Show the dropdown appender whenever the submenu has items, also
		// while dragging to allow inserting element between item and the
		// appender. An empty submenu falls back to the button appender.
		renderAppender: hasChildren
			? InnerBlocks.DefaultBlockAppender
			: isSelected && InnerBlocks.ButtonBlockAppender,
	} );

	const ParentElement = openSubmenusOnClick || isLabelOnly ? 'button' : 'a';

	// A label-only submenu's settings say it doesn't link anywhere, rather
	// than showing an empty link field, with a way to add a link anyway.
	// With the prototypes on, the link is editable unless the menu really
	// opens submenus on click (not just in contentOnly mode, where clicking
	// is forced in the editor), since then the link isn't used.
	let isLinkEditable = ! openSubmenusOnClick;
	if ( isMenuEditingEnabled ) {
		isLinkEditable = isLabelOnly
			? isAddingLink
			: submenuVisibility !== 'click';
	}

	function transformToLink() {
		// The link keeps the submenu's client ID, so List View keeps the
		// item's row and anything focused in it.
		const newLinkBlock = {
			...createBlock( 'core/navigation-link', attributes ),
			clientId,
		};
		// Only a selected submenu passes focus on to the link. Otherwise the
		// replacement would focus whichever block is selected, pulling focus
		// out of List View when the last item is removed there.
		replaceBlocks(
			clientId,
			newLinkBlock,
			undefined,
			isSelected ? 0 : null
		);
	}

	useEffect( () => {
		// If block becomes empty, transform to Navigation Link. With the menu
		// editing prototypes on, sub menus are containers that can be empty
		// (#86178), so they stay sub menus.
		if ( isMenuEditingEnabled ) {
			return;
		}
		if ( ! hasChildren && prevHasChildren ) {
			// This side-effect should not create an undo level as those should
			// only be created via user interactions.
			__unstableMarkNextChangeAsNotPersistent();
			transformToLink();
		}
	}, [ hasChildren, prevHasChildren ] );

	const canConvertToLink =
		! selectedBlockHasChildren || onlyDescendantIsEmptyLink;

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					{ ! openSubmenusOnClick && (
						<ToolbarButton
							// @ts-expect-error -- ToolbarButton props type does not include name.
							name="link"
							icon={ linkIcon }
							title={ __( 'Link' ) }
							shortcut={ displayShortcut.primary( 'k' ) }
							onClick={ () => {
								setIsLinkOpen( true );
							} }
						/>
					) }

					<ToolbarButton
						// @ts-expect-error -- ToolbarButton props type does not include name.
						name="revert"
						icon={ removeSubmenu }
						title={ __( 'Convert to Link' ) }
						onClick={ transformToLink }
						className="wp-block-navigation__submenu__revert"
						disabled={ ! canConvertToLink }
					/>
				</ToolbarGroup>
			</BlockControls>
			<InspectorControls group="content">
				<Controls
					attributes={ attributes }
					setAttributes={ setAttributes }
					clientId={ clientId }
					isLinkEditable={ isLinkEditable }
				/>
				{ isLabelOnly && ! isAddingLink && (
					<LabelOnlyLinkNotice
						onAddLink={ ( event: MouseEvent< HTMLElement > ) => {
							// The button goes away, so move focus to the
							// link field that replaces it.
							const container = event.currentTarget.closest(
								'.components-popover__content, .block-editor-block-inspector'
							);
							setIsAddingLink( true );
							window.requestAnimationFrame( () =>
								container
									?.querySelector< HTMLElement >(
										'.link-preview-button'
									)
									?.focus()
							);
						} }
					/>
				) }
			</InspectorControls>
			<div { ...blockProps }>
				<ParentElement className="wp-block-navigation-item__content">
					{ ! isInvalid && ! isDraft && (
						<>
							<RichText
								ref={ ref }
								identifier="label"
								className="wp-block-navigation-item__label"
								value={ label }
								onChange={ ( labelValue ) =>
									setAttributes( { label: labelValue } )
								}
								onMerge={ mergeBlocks }
								onReplace={ onReplace }
								aria-label={ __( 'Navigation link text' ) }
								placeholder={ itemLabelPlaceholder }
								withoutInteractiveFormatting
								onClick={ () => {
									if (
										! openSubmenusOnClick &&
										! url &&
										! isLabelOnly
									) {
										setIsLinkOpen( true );
									}
								} }
							/>
							{ description && (
								<span className="wp-block-navigation-item__description">
									{ description }
								</span>
							) }
						</>
					) }
					{ ( isInvalid || isDraft ) && (
						<InvalidDraftDisplay
							label={ label }
							isInvalid={ isInvalid }
							isDraft={ isDraft }
							className="wp-block-navigation-item__label"
						/>
					) }
					{ ! openSubmenusOnClick && isLinkOpen && (
						<LinkUI
							clientId={ clientId }
							link={ attributes }
							entity={ {
								entityRecord,
								hasBinding: hasUrlBinding,
								isEntityAvailable: isBoundEntityAvailable,
							} }
							onClose={ () => {
								setIsLinkOpen( false );
							} }
							anchor={ popoverAnchor }
							onRemove={ () => {
								setAttributes( { url: '' } );
								speak( __( 'Link removed.' ), 'assertive' );
							} }
							onChange={ handleLinkChange }
						/>
					) }
				</ParentElement>
				{ ( showSubmenuIcon || openSubmenusOnClick || isLabelOnly ) && (
					<span className="wp-block-navigation__submenu-icon">
						<ItemSubmenuIcon />
					</span>
				) }
				<div { ...innerBlocksProps } />
			</div>
		</>
	);
}

/**
 * Says a label-only submenu (#86936) doesn't link anywhere, in its settings,
 * with a button to add a link anyway.
 *
 * @param {Object}                 props           Component props.
 * @param {(event: Event) => void} props.onAddLink Called to show the link field.
 */
function LabelOnlyLinkNotice( {
	onAddLink,
}: {
	onAddLink: ( event: MouseEvent< HTMLElement > ) => void;
} ) {
	return (
		<Stack
			direction="column"
			gap="sm"
			align="flex-start"
			className="wp-block-navigation-submenu__label-only-notice"
			style={ {
				padding:
					'0 var(--wpds-dimension-padding-lg, 16px) var(--wpds-dimension-padding-lg, 16px)',
			} }
		>
			<Text variant="body-sm" render={ <p /> } style={ { margin: 0 } }>
				{ __(
					'Doesn’t link anywhere. Visitors use it to open and close the submenu.'
				) }
			</Text>
			<WCButton
				__next40pxDefaultSize
				variant="secondary"
				onClick={ onAddLink }
			>
				{ __( 'Add link' ) }
			</WCButton>
		</Stack>
	);
}
