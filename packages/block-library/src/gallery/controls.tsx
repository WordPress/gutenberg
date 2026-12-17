import {
	ToggleControl,
	RangeControl,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
	__experimentalToggleGroupControl as ToggleGroupControl,
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
} from '@wordpress/components';
import {
	InspectorControls,
	store as blockEditorStore,
	useSettings,
} from '@wordpress/block-editor';
import { SelectControl } from '@wordpress/ui';
import { __, _x, sprintf } from '@wordpress/i18n';
import { useSelect, useDispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import type { Block } from '@wordpress/blocks';
import { defaultColumnsNumber, getAspectRatioAttributes } from './shared';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import { addUnavailableItem } from '../utils/add-unavailable-item';
import {
	getGalleryCaptionPosition,
	isValidImageCaptionPosition,
} from '../utils/image-caption-position';
import { ImageCaptionPositionControl } from '../utils/image-caption-position-control';
import {
	getUpdatedLinkTargetSettings,
	getImageSizeAttributes,
} from '../image/utils';
import {
	LINK_DESTINATION_LIGHTBOX,
	DEFAULT_MEDIA_SIZE_SLUG,
	MAX_COLUMNS,
} from './constants';
import { SortImagesControl, SourceOrderControl } from './order-controls';
import type { Order } from './order-options';
import { DEFAULT_ORDERBY, DEFAULT_ORDER } from './dynamic-source';
import { hasSortableImages, sortImageBlocks } from './order-images';
import {
	getViewportGalleryStyle,
	getUpdatedGalleryStyle,
	isValidGalleryColumns,
} from './responsive-styles';
import type {
	GalleryAttributes,
	GalleryControlsProps,
	GalleryImageBlockAttributes,
	GalleryMedia,
} from './types';

const NAVIGATION_BUTTON_TYPE_OPTIONS = [
	{
		label: __( 'Icon' ),
		value: 'icon',
	},
	{
		label: __( 'Text' ),
		value: 'text',
	},
	{
		label: __( 'Both' ),
		value: 'both',
	},
];

/**
 * Returns the 'Resolution' options: the image sizes at least one image has.
 *
 * @param media      Media items of the gallery images.
 * @param imageSizes Image sizes from the block editor settings.
 *
 * @return Image size options.
 */
function getImageSizeOptions(
	media: GalleryMedia[],
	imageSizes: { name: string; slug: string }[]
): { value: string; label: string }[] {
	return imageSizes.reduce< { value: string; label: string }[] >(
		( options, { name, slug } ) => {
			const hasSize = media.some(
				( image ) =>
					image.id &&
					( image.sizes?.[ slug ]?.url ||
						image.media_details?.sizes?.[ slug ]?.source_url )
			);
			if ( hasSize ) {
				options.push( { value: slug, label: name } );
			}
			return options;
		},
		[]
	);
}

export default function GalleryControls( {
	attributes,
	setAttributes,
	clientId,
	viewport,
	innerBlockImages,
	mediaById,
	dynamic,
	updateInnerImages,
	appliedSort,
	setAppliedSort,
	multiGallerySelection,
	showFlexLayoutControls,
}: GalleryControlsProps ) {
	const {
		navigationButtonType,
		columns,
		captionPosition,
		imageCrop,
		randomOrder,
		linkTarget,
		linkTo,
		sizeSlug,
		aspectRatio,
	} = attributes;
	const isDynamic = !! attributes.dynamicContent;
	const isViewportStyleState = !! viewport;

	const [ lightboxSetting, defaultRatios, themeRatios, showDefaultRatios ] =
		useSettings(
			'blocks.core/image.lightbox',
			'dimensions.aspectRatios.default',
			'dimensions.aspectRatios.theme',
			'dimensions.defaultAspectRatios'
		) as [
			{ enabled?: boolean; allowEditing?: boolean } | undefined,
			{ name: string; ratio: string }[] | undefined,
			{ name: string; ratio: string }[] | undefined,
			boolean | undefined,
		];
	const imageSizes = useSelect(
		( select ) =>
			(
				select( blockEditorStore ).getSettings() as {
					imageSizes: { name: string; slug: string }[];
				}
			 ).imageSizes,
		[]
	);
	const { getBlocks } = useSelect( blockEditorStore );
	const { __unstableMarkNextChangeAsNotPersistent, replaceInnerBlocks } =
		useDispatch( blockEditorStore );
	const { createSuccessNotice } = useDispatch( noticesStore );
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	const themeOptions = themeRatios?.map( ( { name, ratio } ) => ( {
		label: name,
		value: ratio,
	} ) );
	const defaultOptions = defaultRatios?.map( ( { name, ratio } ) => ( {
		label: name,
		value: ratio,
	} ) );
	const aspectRatioOptions = [
		{
			label: _x(
				'Original',
				'Aspect ratio option for dimensions control'
			),
			value: 'auto',
		},
		...( showDefaultRatios ? defaultOptions || [] : [] ),
		...( themeOptions || [] ),
	];

	const viewportStyle = isViewportStyleState
		? getViewportGalleryStyle( attributes.style, viewport )
		: {};
	// Normalized so a Gallery with no aspect ratio and one explicitly set to
	// Original compare equal, and a viewport override matching either is
	// dropped rather than stored.
	const baseAspectRatio = aspectRatio || 'auto';
	const hasViewportAspectRatio =
		isViewportStyleState &&
		Object.hasOwn( viewportStyle, 'aspectRatio' ) &&
		typeof viewportStyle.aspectRatio === 'string' &&
		!! viewportStyle.aspectRatio;
	const activeAspectRatio = hasViewportAspectRatio
		? viewportStyle.aspectRatio
		: baseAspectRatio;
	// A saved ratio the theme no longer offers, such as after a theme switch,
	// is listed as unavailable and keeps the control shown.
	const aspectRatioItems = addUnavailableItem(
		aspectRatioOptions,
		activeAspectRatio
	);

	// Hide aspect ratio for multi-selection because it doesn't work across multiple blocks.
	// A viewport override keeps the control shown even when Original is the
	// only item, so the override can still be reset.
	const canSetAspectRatio =
		! multiGallerySelection &&
		( aspectRatioItems.length > 1 || hasViewportAspectRatio );

	const baseColumns = isValidGalleryColumns( columns ) ? columns : undefined;
	const baseImageCrop = typeof imageCrop === 'boolean' ? imageCrop : true;
	// Use the implicit Overlay position for display and viewport comparisons.
	const baseCaptionPosition = getGalleryCaptionPosition( captionPosition );
	const viewportCaptionPosition = isValidImageCaptionPosition(
		viewportStyle.captionPosition
	)
		? viewportStyle.captionPosition
		: undefined;
	const activeCaptionPosition =
		viewportCaptionPosition ?? baseCaptionPosition;
	const hasViewportColumns =
		isViewportStyleState &&
		Object.hasOwn( viewportStyle, 'columns' ) &&
		isValidGalleryColumns( viewportStyle.columns );
	const hasViewportImageCrop =
		isViewportStyleState &&
		Object.hasOwn( viewportStyle, 'imageCrop' ) &&
		typeof viewportStyle.imageCrop === 'boolean';
	const activeColumns = hasViewportColumns
		? viewportStyle.columns
		: baseColumns;
	const activeImageCrop = hasViewportImageCrop
		? viewportStyle.imageCrop
		: baseImageCrop;

	const currentOrder =
		appliedSort &&
		appliedSort.clientIds.length === innerBlockImages.length &&
		appliedSort.clientIds.every(
			( id, index ) => innerBlockImages[ index ].clientId === id
		)
			? appliedSort.order
			: null;

	// State that drives counts/size options should reflect the dynamic media
	// when the gallery is in dynamic mode.
	const displayedImageCount = isDynamic
		? dynamic.dynamicMedia.length
		: innerBlockImages.length;

	// Check if there is at least one image with lightbox enabled. In dynamic
	// mode the images inherit the gallery's link setting, so the lightbox is on
	// when the gallery links images to the lightbox.
	let hasLightboxImages;
	if ( isDynamic ) {
		hasLightboxImages = linkTo === LINK_DESTINATION_LIGHTBOX;
	} else if ( lightboxSetting?.enabled ) {
		hasLightboxImages = innerBlockImages.some(
			( block ) =>
				block.attributes?.lightbox?.enabled === undefined ||
				block.attributes?.lightbox?.enabled === true
		);
	} else {
		hasLightboxImages = innerBlockImages.some(
			( block ) => block.attributes.lightbox?.enabled
		);
	}

	const canSortImages = hasSortableImages( innerBlockImages, mediaById );

	const imageSizeOptions = getImageSizeOptions(
		isDynamic ? dynamic.dynamicMedia : Array.from( mediaById.values() ),
		imageSizes
	);
	const canSetResolution =
		! multiGallerySelection && imageSizeOptions.length > 0;
	const imageSizeItems = addUnavailableItem( imageSizeOptions, sizeSlug );

	function selectRandomOrder() {
		setAttributes( { randomOrder: true } );
	}

	// Choosing any other order turns "Random" off. Called straight after the
	// edit that applies the order, and marked non-persistent so the two writes
	// share one undo level: a single undo restores both the order and Random.
	function clearRandomOrderAfterEdit() {
		if ( randomOrder ) {
			__unstableMarkNextChangeAsNotPersistent();
			setAttributes( { randomOrder: false } );
		}
	}

	// Reorders the inner image blocks in place. Left persistent on purpose so
	// the sort is a single undoable step.
	function sortImages( order: Order ) {
		const sortedBlocks = sortImageBlocks(
			getBlocks( clientId ) as Block< GalleryImageBlockAttributes >[],
			mediaById,
			order
		);
		replaceInnerBlocks( clientId, sortedBlocks );
		clearRandomOrderAfterEdit();
		setAppliedSort( {
			order,
			clientIds: sortedBlocks.map( ( block ) => block.clientId ),
		} );
	}

	// "Custom" is the order arranged in the editor: it turns Random off and
	// forgets any sort applied earlier, so the control reads "Custom" from
	// here on rather than that sort.
	function selectCustomOrder() {
		setAttributes( { randomOrder: false } );
		setAppliedSort( null );
	}

	function changeSourceOrder( { orderby, order }: Order ) {
		dynamic.setSourceOrder( orderby, order );
		clearRandomOrderAfterEdit();
	}

	function setGallerySettings( settings: Record< string, unknown > ) {
		if ( ! isViewportStyleState ) {
			setAttributes( settings );
			return;
		}

		setAttributes( {
			style: getUpdatedGalleryStyle( {
				style: attributes.style,
				viewport: viewport!,
				baseSettings: {
					columns: baseColumns,
					imageCrop: baseImageCrop,
					aspectRatio: baseAspectRatio,
					captionPosition: baseCaptionPosition,
				},
				settings,
			} ),
		} );
	}

	function setColumnsNumber( value?: number ) {
		setGallerySettings( { columns: value } );
	}

	function toggleImageCrop() {
		setGallerySettings( { imageCrop: ! activeImageCrop } );
	}

	function toggleOpenInNewTab( openInNewTab: boolean ) {
		const newLinkTarget = openInNewTab ? '_blank' : undefined;
		setAttributes( { linkTarget: newLinkTarget } );
		updateInnerImages( ( block ) =>
			getUpdatedLinkTargetSettings( newLinkTarget, block.attributes )
		);
		const noticeText = openInNewTab
			? __( 'All gallery images updated to open in new tab' )
			: __( 'All gallery images updated to not open in new tab' );
		createSuccessNotice( noticeText, {
			id: 'gallery-attributes-openInNewTab',
			type: 'snackbar',
		} );
	}

	function updateImagesSize( newSizeSlug: string ) {
		setAttributes( { sizeSlug: newSizeSlug } );
		updateInnerImages(
			( _block, media ) =>
				getImageSizeAttributes(
					media as object,
					newSizeSlug
				) as Record< string, unknown >
		);
		const imageSize = imageSizeOptions.find(
			( size ) => size.value === newSizeSlug
		);

		createSuccessNotice(
			sprintf(
				/* translators: %s: image size settings */
				__( 'All gallery image sizes updated to: %s' ),
				imageSize?.label ?? newSizeSlug
			),
			{
				id: 'gallery-attributes-sizeSlug',
				type: 'snackbar',
			}
		);
	}

	/**
	 * Sets the Gallery's aspect ratio.
	 *
	 * The base value is added to the img element as an inline
	 * style. A viewport value is instead rendered
	 * from the Gallery's responsive CSS, which overrides that inline style.
	 *
	 * @param value Aspect ratio to set. In a viewport state
	 *              `'auto'` is an override that cancels the
	 *              base ratio, while `undefined` removes the
	 *              override so the base value applies again.
	 */
	function setAspectRatio( value?: string ) {
		if ( isViewportStyleState ) {
			setGallerySettings( { aspectRatio: value } );
		} else {
			setAttributes( { aspectRatio: value ?? 'auto' } );
			updateInnerImages( () => getAspectRatioAttributes( value ) );
		}

		const noticeValue = value ?? baseAspectRatio;
		const aspectRatioText = aspectRatioOptions.find(
			( option ) => option.value === noticeValue
		);
		const noticeText = isViewportStyleState
			? sprintf(
					/* translators: 1: viewport name, 2: aspect ratio setting */
					__(
						'Gallery images in the %1$s viewport updated to aspect ratio: %2$s'
					),
					viewport!.replace( '@', '' ),
					aspectRatioText?.label || noticeValue
				)
			: sprintf(
					/* translators: %s: aspect ratio setting */
					__( 'All gallery images updated to aspect ratio: %s' ),
					aspectRatioText?.label || noticeValue
				);

		createSuccessNotice( noticeText, {
			id: 'gallery-attributes-aspectRatio',
			type: 'snackbar',
		} );
	}

	function resetAll() {
		if ( isViewportStyleState ) {
			setGallerySettings( { captionPosition: undefined } );
			return;
		}

		setAttributes( {
			navigationButtonType: 'icon',
			captionPosition: undefined,
			...( ! multiGallerySelection && { randomOrder: false } ),
		} );

		// The remaining settings also update the gallery's images or inner
		// blocks, so they're hidden and not reset for a multi-selection.
		if ( multiGallerySelection ) {
			return;
		}

		if ( isDynamic ) {
			dynamic.setSourceOrder( undefined, undefined );
		}

		if ( sizeSlug !== DEFAULT_MEDIA_SIZE_SLUG ) {
			updateImagesSize( DEFAULT_MEDIA_SIZE_SLUG );
		}

		if ( linkTarget ) {
			toggleOpenInNewTab( false );
		}
	}

	// Columns, aspect ratio and crop describe how the images are laid out
	// and sized, so they join the Layout and Dimensions panels. Their
	// "Reset all" filters mirror each control's own reset.
	function getResetGalleryAttributes(
		attrs: Record< string, unknown >,
		settings: Record< string, unknown >,
		baseValues: Record< string, unknown >
	) {
		if ( ! isViewportStyleState ) {
			return { ...attrs, ...baseValues };
		}
		return {
			...attrs,
			style: getUpdatedGalleryStyle( {
				style: attrs.style as GalleryAttributes[ 'style' ],
				viewport: viewport!,
				baseSettings: {
					columns: baseColumns,
					imageCrop: baseImageCrop,
					aspectRatio: baseAspectRatio,
					captionPosition: baseCaptionPosition,
				},
				settings,
			} ),
		};
	}

	// The style-state group isn't shown for a multi-selection, so neither
	// were these controls while editing a viewport state.
	const showStyleControls = ! (
		isViewportStyleState && multiGallerySelection
	);

	const hasLinkTo = linkTo && linkTo !== 'none';
	const canSetLinkTarget = ! multiGallerySelection && hasLinkTo;

	return (
		<>
			<InspectorControls
				group={ isViewportStyleState ? 'style-state' : 'default' }
			>
				<ToolsPanel
					label={ __( 'Settings' ) }
					resetAll={ resetAll }
					dropdownMenuProps={ dropdownMenuProps }
				>
					{ ! isViewportStyleState && ! multiGallerySelection && (
						// "Random" is stored in both modes. Beyond that, a
						// dynamic gallery's order is a stored query setting,
						// while a static gallery's orders are one-off actions.
						<ToolsPanelItem
							isShownByDefault
							label={ __( 'Order by' ) }
							hasValue={ () =>
								!! randomOrder ||
								( isDynamic &&
									( dynamic.sourceOrderby !==
										DEFAULT_ORDERBY ||
										dynamic.sourceOrder !==
											DEFAULT_ORDER ) )
							}
							onDeselect={ () => {
								if ( isDynamic ) {
									// Two writes, folded into one undo level.
									dynamic.setSourceOrder(
										undefined,
										undefined
									);
									clearRandomOrderAfterEdit();
								} else {
									selectCustomOrder();
								}
							} }
						>
							{ isDynamic ? (
								<SourceOrderControl
									order={ {
										orderby: dynamic.sourceOrderby,
										order: dynamic.sourceOrder,
									} }
									isRandom={ !! randomOrder }
									onChange={ changeSourceOrder }
									onSelectRandom={ selectRandomOrder }
								/>
							) : (
								<SortImagesControl
									currentOrder={ currentOrder }
									isRandom={ !! randomOrder }
									canSort={ canSortImages }
									onSort={ sortImages }
									onSelectCustom={ selectCustomOrder }
									onSelectRandom={ selectRandomOrder }
								/>
							) }
						</ToolsPanelItem>
					) }
					{ ! isViewportStyleState && canSetResolution && (
						<ToolsPanelItem
							isShownByDefault
							label={ __( 'Resolution' ) }
							hasValue={ () =>
								sizeSlug !== DEFAULT_MEDIA_SIZE_SLUG
							}
							onDeselect={ () =>
								updateImagesSize( DEFAULT_MEDIA_SIZE_SLUG )
							}
						>
							<SelectControl
								label={ __( 'Resolution' ) }
								description={ __(
									'Select the size of the source images.'
								) }
								value={
									imageSizeItems.find(
										( item ) => item.value === sizeSlug
									) ?? null
								}
								items={ imageSizeItems }
								onValueChange={ ( item ) => {
									if ( item && item.value !== sizeSlug ) {
										updateImagesSize(
											item.value as string
										);
									}
								} }
							/>
						</ToolsPanelItem>
					) }
					{ ! isViewportStyleState && canSetLinkTarget && (
						<ToolsPanelItem
							isShownByDefault
							label={ __( 'Open images in new tab' ) }
							hasValue={ () => !! linkTarget }
							onDeselect={ () => toggleOpenInNewTab( false ) }
						>
							<ToggleControl
								label={ __( 'Open images in new tab' ) }
								checked={ linkTarget === '_blank' }
								onChange={ toggleOpenInNewTab }
							/>
						</ToolsPanelItem>
					) }
					<ToolsPanelItem
						isShownByDefault
						label={ __( 'Image caption position' ) }
						hasValue={ () =>
							isViewportStyleState
								? viewportCaptionPosition !== undefined
								: baseCaptionPosition === 'outside'
						}
						onDeselect={ () =>
							setGallerySettings( { captionPosition: undefined } )
						}
					>
						<ImageCaptionPositionControl
							value={ activeCaptionPosition }
							onChange={ ( value ) =>
								setGallerySettings( { captionPosition: value } )
							}
						/>
					</ToolsPanelItem>
					{ ! isViewportStyleState &&
						lightboxSetting?.allowEditing &&
						hasLightboxImages && (
							<ToolsPanelItem
								label={ __( 'Navigation button type' ) }
								isShownByDefault
								hasValue={ () =>
									navigationButtonType !== 'icon'
								}
								onDeselect={ () =>
									setAttributes( {
										navigationButtonType: 'icon',
									} )
								}
							>
								<ToggleGroupControl
									label={ __( 'Navigation button type' ) }
									value={ navigationButtonType }
									onChange={ ( value ) =>
										setAttributes( {
											navigationButtonType:
												value as GalleryAttributes[ 'navigationButtonType' ],
										} )
									}
									isBlock
									help={ __(
										'Adjust the appearance of buttons in the lightbox.'
									) }
								>
									{ NAVIGATION_BUTTON_TYPE_OPTIONS.map(
										( option ) => (
											<ToggleGroupControlOption
												key={ option.value }
												value={ option.value }
												label={ option.label }
											/>
										)
									) }
								</ToggleGroupControl>
							</ToolsPanelItem>
						) }
				</ToolsPanel>
			</InspectorControls>
			{ showStyleControls &&
				showFlexLayoutControls &&
				displayedImageCount > 1 && (
					<InspectorControls
						group="layout"
						resetAllFilter={ ( attrs: Record< string, unknown > ) =>
							getResetGalleryAttributes(
								attrs,
								{ columns: undefined },
								{ columns: undefined }
							)
						}
					>
						{ showFlexLayoutControls && displayedImageCount > 1 && (
							<ToolsPanelItem
								panelId={ clientId }
								isShownByDefault
								label={ __( 'Columns' ) }
								hasValue={ () =>
									isViewportStyleState
										? hasViewportColumns
										: !! activeColumns &&
											activeColumns !==
												displayedImageCount
								}
								onDeselect={ () =>
									setColumnsNumber( undefined )
								}
							>
								<RangeControl
									label={ __( 'Columns' ) }
									value={
										activeColumns
											? activeColumns
											: defaultColumnsNumber(
													displayedImageCount
												)
									}
									onChange={ setColumnsNumber }
									min={ 1 }
									max={ Math.min(
										MAX_COLUMNS,
										displayedImageCount
									) }
									required
								/>
							</ToolsPanelItem>
						) }
					</InspectorControls>
				) }
			{ showStyleControls &&
				( canSetAspectRatio || showFlexLayoutControls ) && (
					<InspectorControls
						group="dimensions"
						resetAllFilter={ ( attrs: Record< string, unknown > ) =>
							getResetGalleryAttributes(
								attrs,
								{
									imageCrop: undefined,
									// In a viewport state the aspect ratio only lives in
									// the gallery's style. The base ratio is also copied
									// to every image, which a filter can't do, so it's
									// reset from its own control instead.
									...( ! multiGallerySelection && {
										aspectRatio: undefined,
									} ),
								},
								showFlexLayoutControls
									? { imageCrop: true }
									: {}
							)
						}
					>
						{ canSetAspectRatio && (
							<ToolsPanelItem
								panelId={ clientId }
								hasValue={ () =>
									isViewportStyleState
										? hasViewportAspectRatio
										: activeAspectRatio !== 'auto'
								}
								label={ __( 'Aspect ratio' ) }
								onDeselect={ () =>
									// In a viewport state this clears the override
									// so the base ratio applies again, rather than
									// overriding it with Original.
									setAspectRatio(
										isViewportStyleState
											? undefined
											: 'auto'
									)
								}
								isShownByDefault
							>
								<SelectControl
									label={ __( 'Aspect ratio' ) }
									description={ __(
										'Set a consistent aspect ratio for all images in the gallery.'
									) }
									value={
										aspectRatioItems.find(
											( item ) =>
												item.value === activeAspectRatio
										) ?? null
									}
									items={ aspectRatioItems }
									onValueChange={ ( item ) => {
										if (
											item &&
											item.value !== activeAspectRatio
										) {
											setAspectRatio(
												item.value as string
											);
										}
									} }
								>
									{ aspectRatioItems.map( ( item, index ) => (
										<SelectControl.Item
											key={ `${ item.value }-${ index }` }
											value={ item }
											label={ item.label }
											disabled={ item.disabled }
										>
											<SelectControl.ItemLabel>
												{ item.label }
											</SelectControl.ItemLabel>
										</SelectControl.Item>
									) ) }
								</SelectControl>
							</ToolsPanelItem>
						) }
						{ showFlexLayoutControls && (
							<ToolsPanelItem
								panelId={ clientId }
								isShownByDefault
								label={ __( 'Crop images to fit' ) }
								hasValue={ () =>
									isViewportStyleState
										? hasViewportImageCrop
										: ! activeImageCrop
								}
								onDeselect={ () =>
									setGallerySettings( {
										imageCrop: isViewportStyleState
											? undefined
											: true,
									} )
								}
							>
								<ToggleControl
									label={ __( 'Crop images to fit' ) }
									checked={ activeImageCrop }
									onChange={ toggleImageCrop }
								/>
							</ToolsPanelItem>
						) }
					</InspectorControls>
				) }
		</>
	);
}
