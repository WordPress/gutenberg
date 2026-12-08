import clsx from 'clsx';
import { __ } from '@wordpress/i18n';
import {
	InspectorControls,
	useBlockProps,
	store as blockEditorStore,
	RichText,
	useBackgroundProps,
	__experimentalUseBorderProps as useBorderProps,
	__experimentalUseColorProps as useColorProps,
	__experimentalGetShadowClassesAndStyles as getShadowClassesAndStyles,
	__experimentalGetSpacingClassesAndStyles as getSpacingClassesAndStyles,
} from '@wordpress/block-editor';
import {
	TextControl,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { useSelect, useDispatch, useRegistry } from '@wordpress/data';
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { useMergeRefs, useRefEffect } from '@wordpress/compose';
import type { Block } from '@wordpress/blocks';
import TabToolbarControls from '../tabs/tab-toolbar-controls';
import TabMovers from './tab-movers';
import useTabActions from '../tabs/use-tab-actions';
import observeTabListOrientation from '../tabs/observe-tab-list-orientation';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import type { TabListOrientation, TabsAttributes } from '../tabs/types';
import type { TabPanelAttributes } from '../tab-panel/types';
import type { TabListEditProps } from './types';

const EMPTY_ARRAY: Block[] = [];

function Edit( {
	attributes,
	clientId,
	setAttributes,
	__unstableLayoutClassNames: layoutClassNames,
}: TabListEditProps ) {
	const { ariaLabel } = attributes;

	const backgroundProps = useBackgroundProps( attributes );
	const colorProps = useColorProps( attributes );
	const borderProps = useBorderProps( attributes );
	const spacingProps = getSpacingClassesAndStyles( attributes );
	const shadowProps = getShadowClassesAndStyles( attributes );
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	const {
		tabsClientId,
		tabPanels,
		editorActiveTabIndex,
		activeTabIndex,
		isBeside,
	} = useSelect(
		( select ) => {
			const { getBlockRootClientId, getBlockAttributes, getBlocks } =
				select( blockEditorStore );

			const rootClientId = getBlockRootClientId( clientId );
			const tabsAttributes = getBlockAttributes(
				rootClientId!
			) as Partial< TabsAttributes > | null;
			const tabPanelsBlock = getBlocks( rootClientId )?.find(
				( block ) => block.name === 'core/tab-panels'
			);

			return {
				tabsClientId: rootClientId,
				tabPanels: tabPanelsBlock?.innerBlocks ?? EMPTY_ARRAY,
				editorActiveTabIndex: tabsAttributes?.editorActiveTabIndex,
				activeTabIndex: tabsAttributes?.activeTabIndex ?? 0,
				isBeside: tabsAttributes?.tabPlacement === 'beside',
			};
		},
		[ clientId ]
	);
	const registry = useRegistry();
	const { isBlockSelected, hasSelectedInnerBlock } =
		useSelect( blockEditorStore );
	const {
		updateBlockAttributes,
		selectBlock,
		__unstableMarkNextChangeAsNotPersistent,
	} = useDispatch( blockEditorStore );
	const { insertTab, removeTab } = useTabActions( tabsClientId );

	// Fall back to the first tab when the index points past the last tab,
	// matching the front end.
	const activeIndex = editorActiveTabIndex ?? activeTabIndex;
	const effectiveActiveIndex =
		activeIndex < tabPanels.length ? activeIndex : 0;
	const tabsList = useMemo(
		() =>
			tabPanels.map( ( tab ) => ( {
				label:
					( tab.attributes as Partial< TabPanelAttributes > ).label ||
					'',
				clientId: tab.clientId,
			} ) ),
		[ tabPanels ]
	);

	function selectTabPanel( tabIndex: number ) {
		if ( tabsClientId && tabIndex !== effectiveActiveIndex ) {
			// Batch the selection and index update so the sync effect in
			// the tab-panel block can't revert the switch from a stale
			// inner-block selection in the previously active panel.
			registry.batch( () => {
				selectBlock( clientId );
				__unstableMarkNextChangeAsNotPersistent();
				updateBlockAttributes( tabsClientId, {
					editorActiveTabIndex: tabIndex,
				} );
			} );
		}
	}

	function handleLabelChange( tabIndex: number, newLabel: string ) {
		const tab = tabsList[ tabIndex ];
		if ( tab?.clientId ) {
			updateBlockAttributes( tab.clientId, { label: newLabel } );
		}
	}

	const menuRef = useRef< HTMLDivElement | null >( null );
	const prevTabCountRef = useRef( tabsList.length );
	const [ orientation, setOrientation ] =
		useState< TabListOrientation >( 'horizontal' );

	const orientationRef = useRefEffect< HTMLDivElement >(
		( tabList ) => {
			if ( ! isBeside ) {
				return;
			}

			let isVertical = false;
			const stopObserving = observeTabListOrientation(
				tabList,
				( nextOrientation ) => {
					isVertical = nextOrientation === 'vertical';
					setOrientation( nextOrientation );
				}
			);

			function onKeyDown( event: KeyboardEvent ) {
				// Keep Left and Right for editing the label without letting
				// WritingFlow move the caret into a different vertical tab.
				if (
					isVertical &&
					( event.key === 'ArrowLeft' ||
						event.key === 'ArrowRight' ) &&
					! event.altKey &&
					! event.ctrlKey &&
					! event.metaKey &&
					! event.shiftKey
				) {
					event.stopPropagation();
				}
			}

			tabList.addEventListener( 'keydown', onKeyDown );
			return () => {
				tabList.removeEventListener( 'keydown', onKeyDown );
				stopObserving?.();
			};
		},
		[ isBeside ]
	);
	const tabListRef = useMergeRefs( [ menuRef, orientationRef ] );

	// When tabs are added or removed, focus the appropriate button.
	useEffect( () => {
		const prevCount = prevTabCountRef.current;
		prevTabCountRef.current = tabsList.length;

		if ( ! menuRef.current || tabsList.length === prevCount ) {
			return;
		}

		// Only move focus during active editing, not external data changes.
		if (
			! isBlockSelected( tabsClientId! ) &&
			! hasSelectedInnerBlock( tabsClientId!, true )
		) {
			return;
		}

		const focusButtonAt = ( index: number ) => {
			window.requestAnimationFrame( () => {
				const button =
					menuRef.current?.querySelectorAll( 'button' )?.[ index ];
				(
					button?.querySelector< HTMLElement >(
						'[contenteditable]'
					) ?? button
				)?.focus();
			} );
		};

		focusButtonAt( effectiveActiveIndex );
	}, [
		effectiveActiveIndex,
		hasSelectedInnerBlock,
		isBlockSelected,
		tabsClientId,
		tabsList.length,
	] );

	const blockProps = useBlockProps( {
		role: 'tablist',
		'aria-orientation': isBeside ? orientation : undefined,
		ref: tabListRef,
		// Applied manually since this block has no inner blocks for the layout
		// support to add its container classes to.
		className: layoutClassNames,
	} );

	const buttonClassName = clsx(
		backgroundProps.className,
		colorProps.className,
		borderProps.className
	);

	const buttonStyle = {
		...backgroundProps.style,
		...colorProps.style,
		...borderProps.style,
		...spacingProps.style,
		...shadowProps.style,
	};

	return (
		<>
			<InspectorControls group="settings">
				<ToolsPanel
					label={ __( 'Settings' ) }
					resetAll={ () =>
						setAttributes( {
							ariaLabel: undefined,
						} )
					}
					dropdownMenuProps={ dropdownMenuProps }
				>
					<ToolsPanelItem
						label={ __( 'Label' ) }
						isShownByDefault
						hasValue={ () => !! ariaLabel }
						onDeselect={ () =>
							setAttributes( { ariaLabel: undefined } )
						}
					>
						<TextControl
							label={ __( 'Label' ) }
							help={ __(
								'Briefly describe this tab section for screen reader users. Examples: Event information, Product details, and Account settings.'
							) }
							value={ ariaLabel || '' }
							onChange={ ( value ) =>
								setAttributes( {
									ariaLabel: value || undefined,
								} )
							}
						/>
					</ToolsPanelItem>
				</ToolsPanel>
			</InspectorControls>
			<TabMovers tabsClientId={ tabsClientId } />
			<TabToolbarControls tabsClientId={ tabsClientId } />
			<div { ...blockProps }>
				{ tabsList.map( ( tab, index ) => {
					const isActive = index === effectiveActiveIndex;
					return (
						<button
							key={ tab.clientId || index }
							type="button"
							role="tab"
							aria-selected={ isActive }
							className={ buttonClassName || undefined }
							style={ buttonStyle }
							tabIndex={ -1 }
							// Activate the matching panel whenever this tab
							// receives focus — whether from a click or the caret
							// moving into the label via the keyboard.
							onFocus={ () => {
								selectTabPanel( index );
							} }
						>
							<RichText
								tagName="span"
								withoutInteractiveFormatting
								placeholder={ __( 'Tab title' ) }
								value={ tab.label }
								onChange={ ( newLabel ) =>
									handleLabelChange( index, newLabel )
								}
								__unstableOnSplitAtEnd={ () =>
									insertTab( index + 1 )
								}
								onRemove={ () => removeTab( index ) }
							/>
						</button>
					);
				} ) }
			</div>
		</>
	);
}

export default Edit;
