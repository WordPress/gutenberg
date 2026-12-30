import clsx from 'clsx';
import { __ } from '@wordpress/i18n';
import { useDispatch, useSelect } from '@wordpress/data';
import { useState, useRef } from '@wordpress/element';
import {
	BlockControls,
	BlockVerticalAlignmentControl,
	useInnerBlocksProps,
	InspectorControls,
	MediaReplaceFlow,
	useBlockProps,
	__experimentalImageURLInputUI as ImageURLInputUI,
	store as blockEditorStore,
	useBlockEditingMode,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import {
	RangeControl,
	TextareaControl as WCTextareaControl,
	ToggleControl,
	ToolbarButton,
	ExternalLink,
	FocalPointPicker,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { isBlobURL, getBlobTypeByURL } from '@wordpress/blob';
import { pullLeft, pullRight } from '@wordpress/icons';
import { useEntityProp, store as coreStore } from '@wordpress/core-data';
import { store as noticesStore } from '@wordpress/notices';
import { getFilename } from '@wordpress/url';
import type { BlockEditProps } from '@wordpress/blocks';
import {
	getMediaAspectRatioProps,
	isMediaAspectRatioAware as getIsMediaAspectRatioAware,
} from './aspect-ratio';
import MediaContainer from './media-container';
import {
	ALLOWED_MEDIA_TYPES,
	DEFAULT_MEDIA_SIZE_SLUG,
	WIDTH_CONSTRAINT_PERCENTAGE,
	LINK_DESTINATION_NONE,
	LINK_DESTINATION_MEDIA,
	LINK_DESTINATION_ATTACHMENT,
} from './constants';
import { unlock } from '../lock-unlock';
import { getDefaultLinkDestination } from '../image/utils';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import { MediaControl } from '../utils/media-control';
import type {
	FocalPoint,
	MediaTextAttributes,
	MediaTextEditProps,
	MediaTextMedia,
	MediaTextResolutionToolProps,
} from './types';

const { ResolutionTool, cleanEmptyObject, useResolvedStyle } = unlock(
	blockEditorPrivateApis
);

// this limits the resize to a safe zone to avoid making broken layouts
const applyWidthConstraints = ( width: number ): number =>
	Math.max(
		WIDTH_CONSTRAINT_PERCENTAGE,
		Math.min( width, 100 - WIDTH_CONSTRAINT_PERCENTAGE )
	);

function getImageSourceUrlBySizeSlug(
	image: MediaTextMedia | null | undefined,
	slug: string
) {
	return image?.media_details?.sizes?.[ slug ]?.source_url;
}

function attributesFromMedia( {
	attributes: { linkDestination, href },
	setAttributes,
}: {
	attributes: Pick< MediaTextAttributes, 'linkDestination' | 'href' >;
	setAttributes: BlockEditProps< MediaTextAttributes >[ 'setAttributes' ];
} ) {
	return ( media?: MediaTextMedia ) => {
		if ( ! media || ! media.url ) {
			setAttributes( {
				mediaAlt: undefined,
				mediaId: undefined,
				mediaType: undefined,
				mediaUrl: undefined,
				mediaLink: undefined,
				href: undefined,
				focalPoint: undefined,
				useFeaturedImage: false,
			} );
			return;
		}

		if ( isBlobURL( media.url ) ) {
			media.type = getBlobTypeByURL( media.url ) as
				'image' | 'video' | undefined;
		}

		let mediaType: 'image' | 'video' | undefined;
		let src: string | undefined;
		// For media selections originated from a file upload.
		if ( media.media_type ) {
			if ( media.media_type === 'image' ) {
				mediaType = 'image';
			} else {
				// only images and videos are accepted so if the media_type is not an image we can assume it is a video.
				// video contain the media type of 'file' in the object returned from the rest api.
				mediaType = 'video';
			}
		} else {
			// For media selections originated from existing files in the media library.
			mediaType = media.type;
		}

		if ( mediaType === 'image' ) {
			// Try the "large" size URL, falling back to the "full" size URL below.
			src =
				media.sizes?.large?.url ||
				media.media_details?.sizes?.large?.source_url;
		}

		let newLinkDestination = linkDestination;
		let newHref = href;

		// Only apply default link behavior for images (not videos).
		if ( mediaType === 'image' ) {
			if ( ! newLinkDestination ) {
				const defaultDestination = getDefaultLinkDestination();
				// Media & Text has no custom link destination.
				newLinkDestination = [
					LINK_DESTINATION_MEDIA,
					LINK_DESTINATION_ATTACHMENT,
				].includes( defaultDestination )
					? defaultDestination
					: LINK_DESTINATION_NONE;
			}

			// Set href based on linkDestination.
			switch ( newLinkDestination ) {
				case LINK_DESTINATION_MEDIA:
					newHref = media.url;
					break;
				case LINK_DESTINATION_ATTACHMENT:
					newHref = media.link;
					break;
			}
		}

		setAttributes( {
			mediaAlt: media.alt,
			mediaId: media.id,
			mediaType,
			mediaUrl: src || media.url,
			mediaLink: media.link || undefined,
			href: newHref,
			linkDestination: newLinkDestination,
			focalPoint: undefined,
			useFeaturedImage: false,
		} );
	};
}

function MediaTextResolutionTool( {
	image,
	value,
	onChange,
}: MediaTextResolutionToolProps ) {
	const { imageSizes } = useSelect( ( select ) => {
		const { getSettings } = select( blockEditorStore );
		return {
			imageSizes: (
				getSettings() as {
					imageSizes?: { name: string; slug: string }[];
				}
			 ).imageSizes,
		};
	}, [] );

	if ( ! imageSizes?.length ) {
		return null;
	}

	const imageSizeOptions = imageSizes
		.filter( ( { slug } ) => getImageSourceUrlBySizeSlug( image, slug ) )
		.map( ( { name, slug } ) => ( { value: slug, label: name } ) );

	return (
		<ResolutionTool
			value={ value }
			defaultValue={ DEFAULT_MEDIA_SIZE_SLUG }
			options={ imageSizeOptions }
			onChange={ onChange }
		/>
	);
}

function MediaTextEdit( {
	attributes,
	name,
	isSelected,
	setAttributes,
	context: { postId, postType },
}: MediaTextEditProps ) {
	const {
		className,
		focalPoint,
		href,
		imageFill,
		isStackedOnMobile,
		linkClass,
		linkDestination,
		linkTarget,
		mediaAlt,
		mediaId,
		mediaPosition,
		mediaType,
		mediaUrl,
		mediaWidth,
		mediaSizeSlug,
		rel,
		style: blockStyle,
		verticalAlignment,
		allowedBlocks,
		useFeaturedImage,
	} = attributes;

	const dimensionsProps = getMediaAspectRatioProps( attributes );
	// The aspect ratio and "Crop image to fill" are mutually exclusive. Enabling
	// fill clears the aspect ratio, and an aspect ratio set afterwards turns fill
	// off, so whichever was set last applies.
	const hasAspectRatio = !! dimensionsProps.className;
	const isImageFill = !! imageFill && ! hasAspectRatio;
	// A ratio from Global Styles only reaches media marked aspect ratio aware,
	// so the focal point is kept on that media too, ready for when it applies.
	const isMediaAspectRatioAware = getIsMediaAspectRatioAware( attributes );
	// Global Styles can set a ratio for the block type or for a style variation
	// applied to the block. Only then is the media cropped without a ratio on
	// the block, so only then does the focal point picker apply. The picker is
	// in the inspector, so the cascade is only resolved for the selected block.
	const { value: inheritedStyle } = useResolvedStyle(
		isSelected && isMediaAspectRatioAware && ! hasAspectRatio ? name : null,
		className
	);
	const inheritedAspectRatio = inheritedStyle?.dimensions?.aspectRatio;
	const hasInheritedAspectRatio =
		!! inheritedAspectRatio &&
		`${ inheritedAspectRatio }`.trim().toLowerCase() !== 'auto';
	const isMediaCropped =
		hasAspectRatio ||
		( isMediaAspectRatioAware && hasInheritedAspectRatio );

	const [ featuredImage ] = useEntityProp(
		'postType',
		postType!,
		'featured_media',
		postId
	);

	const { featuredImageMedia } = useSelect(
		( select ) => {
			return {
				featuredImageMedia:
					featuredImage && useFeaturedImage
						? ( select( coreStore ).getEntityRecord(
								'postType',
								'attachment',
								featuredImage as number,
								{
									context: 'view',
								}
							) as MediaTextMedia | undefined )
						: undefined,
			};
		},
		[ featuredImage, useFeaturedImage ]
	);

	const { image } = useSelect(
		( select ) => {
			return {
				image:
					mediaId && isSelected
						? ( select( coreStore ).getEntityRecord(
								'postType',
								'attachment',
								mediaId,
								{
									context: 'view',
								}
							) as MediaTextMedia | null | undefined )
						: null,
			};
		},
		[ isSelected, mediaId ]
	);

	const featuredImageURL = useFeaturedImage
		? featuredImageMedia?.source_url
		: '';
	const featuredImageAlt = useFeaturedImage
		? featuredImageMedia?.alt_text
		: '';

	const toggleUseFeaturedImage = () => {
		setAttributes( {
			imageFill: false,
			mediaType: 'image',
			mediaId: undefined,
			mediaUrl: undefined,
			mediaAlt: undefined,
			mediaLink: undefined,
			linkDestination: undefined,
			linkTarget: undefined,
			linkClass: undefined,
			rel: undefined,
			href: undefined,
			useFeaturedImage: ! useFeaturedImage,
		} );
	};

	const refMedia = useRef< HTMLImageElement & HTMLVideoElement >( null );
	const imperativeFocalPointPreview = ( value: FocalPoint ) => {
		const { style } = refMedia.current!;
		const { x, y } = value;
		style.objectPosition = `${ x * 100 }% ${ y * 100 }%`;
	};

	const [ temporaryMediaWidth, setTemporaryMediaWidth ] = useState<
		number | null
	>( null );

	const onSelectMedia = attributesFromMedia( { attributes, setAttributes } );

	const onSetHref = ( props: object ) => {
		setAttributes( props );
	};

	const onWidthChange = ( width: number ) => {
		setTemporaryMediaWidth( applyWidthConstraints( width ) );
	};
	const commitWidthChange = ( width?: number ) => {
		setAttributes( {
			mediaWidth: applyWidthConstraints( width! ),
		} );
		setTemporaryMediaWidth( null );
	};

	const classNames = clsx( {
		'has-media-on-the-right': 'right' === mediaPosition,
		'is-selected': isSelected,
		'is-stacked-on-mobile': isStackedOnMobile,
		[ `is-vertically-aligned-${ verticalAlignment }` ]: verticalAlignment,
		'is-image-fill-element': isImageFill,
	} );
	const widthString = `${ temporaryMediaWidth || mediaWidth }%`;
	const gridTemplateColumns =
		'right' === mediaPosition
			? `1fr ${ widthString }`
			: `${ widthString } 1fr`;
	const style = {
		gridTemplateColumns,
		msGridColumns: gridTemplateColumns,
	};
	const onMediaAltChange = ( newMediaAlt: string ) => {
		setAttributes( { mediaAlt: newMediaAlt } );
	};
	const onVerticalAlignmentChange = (
		alignment?: 'top' | 'center' | 'bottom' | 'stretch' | 'space-between'
	) => {
		setAttributes( { verticalAlignment: alignment } );
	};
	const updateImage = ( newMediaSizeSlug: string ) => {
		const newUrl = getImageSourceUrlBySizeSlug( image, newMediaSizeSlug );

		if ( ! newUrl ) {
			return null;
		}

		setAttributes( {
			mediaUrl: newUrl,
			mediaSizeSlug: newMediaSizeSlug,
		} );
		return undefined;
	};
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	const { createErrorNotice } = useDispatch( noticesStore );

	const onUploadError = ( message: string ) => {
		createErrorNotice( message, { type: 'snackbar' } );
	};

	/*
	 * Rendered here, not in `MediaContainer`, whose parent element changes
	 * between the placeholder and the media. React would remount it there,
	 * losing focus when media is added or reset.
	 */
	const toolbarMediaUrl =
		useFeaturedImage && featuredImageURL ? featuredImageURL : mediaUrl;
	const mediaToolbar = (
		<BlockControls group="other">
			<MediaReplaceFlow
				mediaId={ mediaId }
				mediaURL={ toolbarMediaUrl }
				allowedTypes={ ALLOWED_MEDIA_TYPES }
				onSelect={ onSelectMedia }
				onToggleFeaturedImage={ toggleUseFeaturedImage }
				useFeaturedImage={ useFeaturedImage }
				name={ toolbarMediaUrl ? __( 'Replace' ) : __( 'Add media' ) }
				onReset={ () => onSelectMedia( undefined ) }
			/>
		</BlockControls>
	);

	const mediaInspectorPanel = isSelected ? (
		<InspectorControls group="content">
			<ToolsPanel
				label={ __( 'Media' ) }
				resetAll={ () => onSelectMedia( undefined ) }
				dropdownMenuProps={ dropdownMenuProps }
			>
				<ToolsPanelItem
					label={ __( 'Media' ) }
					hasValue={ () => !! mediaUrl || !! useFeaturedImage }
					onDeselect={ () => onSelectMedia( undefined ) }
					isShownByDefault
				>
					<MediaControl
						mediaId={ mediaId }
						mediaUrl={ mediaUrl || featuredImageURL }
						mediaType={ mediaType }
						filename={
							image?.media_details?.sizes?.full?.file ||
							image?.slug ||
							getFilename( mediaUrl )
						}
						allowedTypes={ ALLOWED_MEDIA_TYPES }
						onSelect={ onSelectMedia }
						onError={ onUploadError }
						onReset={ () => onSelectMedia( undefined ) }
						useFeaturedImage={ useFeaturedImage }
						onToggleFeaturedImage={ toggleUseFeaturedImage }
						emptyLabel={ __( 'Add media' ) }
					/>
				</ToolsPanelItem>
			</ToolsPanel>
		</InspectorControls>
	) : null;

	const mediaTextGeneralSettings = (
		<ToolsPanel
			label={ __( 'Settings' ) }
			resetAll={ () => {
				setAttributes( {
					isStackedOnMobile: true,
					imageFill: false,
					mediaAlt: '',
					focalPoint: undefined,
					mediaWidth: 50,
				} );
				updateImage( DEFAULT_MEDIA_SIZE_SLUG );
			} }
			dropdownMenuProps={ dropdownMenuProps }
		>
			<ToolsPanelItem
				label={ __( 'Media width' ) }
				isShownByDefault
				hasValue={ () => mediaWidth !== 50 }
				onDeselect={ () => setAttributes( { mediaWidth: 50 } ) }
			>
				<RangeControl
					label={ __( 'Media width' ) }
					value={ temporaryMediaWidth || mediaWidth }
					onChange={ commitWidthChange }
					min={ WIDTH_CONSTRAINT_PERCENTAGE }
					max={ 100 - WIDTH_CONSTRAINT_PERCENTAGE }
				/>
			</ToolsPanelItem>
			<ToolsPanelItem
				label={ __( 'Stack on mobile' ) }
				isShownByDefault
				hasValue={ () => ! isStackedOnMobile }
				onDeselect={ () =>
					setAttributes( { isStackedOnMobile: true } )
				}
			>
				<ToggleControl
					label={ __( 'Stack on mobile' ) }
					checked={ isStackedOnMobile }
					onChange={ () =>
						setAttributes( {
							isStackedOnMobile: ! isStackedOnMobile,
						} )
					}
				/>
			</ToolsPanelItem>
			{ mediaType === 'image' && (
				<ToolsPanelItem
					label={ __( 'Crop image to fill' ) }
					isShownByDefault
					hasValue={ () => isImageFill }
					onDeselect={ () => setAttributes( { imageFill: false } ) }
				>
					<ToggleControl
						label={ __( 'Crop image to fill' ) }
						checked={ isImageFill }
						onChange={ () => {
							const newImageFill = ! isImageFill;
							// Enabling fill clears any aspect ratio, as the two
							// settings are mutually exclusive.
							const newStyle = newImageFill
								? cleanEmptyObject( {
										...blockStyle,
										dimensions: {
											...blockStyle?.dimensions,
											aspectRatio: undefined,
										},
									} )
								: blockStyle;
							setAttributes( {
								imageFill: newImageFill,
								style: newStyle,
							} );
						} }
					/>
				</ToolsPanelItem>
			) }
			{ ( isImageFill || isMediaCropped ) &&
				( mediaUrl || featuredImageURL ) &&
				mediaType === 'image' && (
					<ToolsPanelItem
						label={ __( 'Focal point' ) }
						isShownByDefault
						hasValue={ () => !! focalPoint }
						onDeselect={ () =>
							setAttributes( { focalPoint: undefined } )
						}
					>
						<FocalPointPicker
							label={ __( 'Focal point' ) }
							url={
								( useFeaturedImage && featuredImageURL
									? featuredImageURL
									: mediaUrl )!
							}
							value={ focalPoint! }
							onChange={ ( value ) =>
								setAttributes( { focalPoint: value } )
							}
							onDragStart={ imperativeFocalPointPreview }
							onDrag={ imperativeFocalPointPreview }
						/>
					</ToolsPanelItem>
				) }
			{ mediaType === 'image' && mediaUrl && ! useFeaturedImage && (
				<ToolsPanelItem
					label={ __( 'Alternative text' ) }
					isShownByDefault
					hasValue={ () => !! mediaAlt }
					onDeselect={ () => setAttributes( { mediaAlt: '' } ) }
				>
					<WCTextareaControl
						label={ __( 'Alternative text' ) }
						value={ mediaAlt }
						onChange={ onMediaAltChange }
						help={
							<>
								<ExternalLink
									href={
										// translators: Localized tutorial, if one exists. W3C Web Accessibility Initiative link has list of existing translations.
										__(
											'https://www.w3.org/WAI/tutorials/images/decision-tree/'
										)
									}
								>
									{ __(
										'Describe the purpose of the image.'
									) }
								</ExternalLink>
								<br />
								{ __( 'Leave empty if decorative.' ) }
							</>
						}
					/>
				</ToolsPanelItem>
			) }
			{ mediaType === 'image' && ! useFeaturedImage && (
				<MediaTextResolutionTool
					image={ image }
					value={ mediaSizeSlug }
					onChange={ updateImage }
				/>
			) }
		</ToolsPanel>
	);

	const blockProps = useBlockProps( {
		className: classNames,
		style,
	} );

	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'wp-block-media-text__content' },
		{ allowedBlocks }
	);

	const blockEditingMode = useBlockEditingMode();

	return (
		<>
			{ mediaToolbar }
			{ mediaInspectorPanel }
			<InspectorControls>{ mediaTextGeneralSettings }</InspectorControls>
			<BlockControls group="block">
				{ blockEditingMode === 'default' && (
					<>
						<BlockVerticalAlignmentControl
							onChange={ onVerticalAlignmentChange }
							value={ verticalAlignment }
							label={ __( 'Align media and text vertically' ) }
						/>
						<ToolbarButton
							icon={ pullLeft }
							title={ __( 'Show media on left' ) }
							isActive={ mediaPosition === 'left' }
							onClick={ () =>
								setAttributes( { mediaPosition: 'left' } )
							}
						/>
						<ToolbarButton
							icon={ pullRight }
							title={ __( 'Show media on right' ) }
							isActive={ mediaPosition === 'right' }
							onClick={ () =>
								setAttributes( { mediaPosition: 'right' } )
							}
						/>
					</>
				) }

				{ mediaType === 'image' && ! useFeaturedImage && (
					<ImageURLInputUI
						url={ href || '' }
						onChangeUrl={ onSetHref }
						linkDestination={ linkDestination }
						mediaType={ mediaType }
						mediaUrl={
							( image && image.source_url ) as string | undefined
						}
						mediaLink={
							( image && image.link ) as string | undefined
						}
						linkTarget={ linkTarget }
						linkClass={ linkClass }
						rel={ rel }
					/>
				) }
			</BlockControls>
			<div { ...blockProps }>
				{ mediaPosition === 'right' && <div { ...innerBlocksProps } /> }
				<MediaContainer
					className={ clsx( 'wp-block-media-text__media', {
						'is-aspect-ratio-aware': isMediaAspectRatioAware,
					} ) }
					onSelectMedia={ onSelectMedia }
					onWidthChange={ onWidthChange }
					commitWidthChange={ commitWidthChange }
					refMedia={ refMedia }
					enableResize={ blockEditingMode === 'default' }
					toggleUseFeaturedImage={ toggleUseFeaturedImage }
					{ ...{
						dimensionsProps,
						focalPoint,
						imageFill: isImageFill,
						isAspectRatioAware: isMediaAspectRatioAware,
						isSelected,
						isStackedOnMobile,
						mediaAlt,
						mediaId,
						mediaPosition,
						mediaType,
						mediaUrl,
						mediaWidth,
						useFeaturedImage,
						featuredImageURL,
						featuredImageAlt,
					} }
				/>
				{ mediaPosition !== 'right' && <div { ...innerBlocksProps } /> }
			</div>
		</>
	);
}

export default MediaTextEdit;
