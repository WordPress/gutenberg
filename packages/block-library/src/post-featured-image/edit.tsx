import type { CSSProperties, ReactNode } from 'react';
import type { Block, BlockEditProps } from '@wordpress/blocks';
import clsx from 'clsx';
import { isBlobURL } from '@wordpress/blob';
import { useEntityProp, store as coreStore } from '@wordpress/core-data';
import { useSelect, useDispatch } from '@wordpress/data';
import {
	ToggleControl,
	Placeholder,
	Button as WCButton,
	Spinner as WCSpinner,
	TextControl,
	ExternalLink,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import {
	InspectorControls,
	BlockControls,
	MediaPlaceholder,
	MediaReplaceFlow,
	useBlockProps,
	__experimentalUseBorderProps as useBorderProps,
	__experimentalGetShadowClassesAndStyles as getShadowClassesAndStyles,
	useBlockEditingMode,
	privateApis as blockEditorPrivateApis,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import {
	useMemo,
	useState,
	createInterpolateElement,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { upload } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { getFilename } from '@wordpress/url';
import DimensionControls from './dimension-controls';
import OverlayControls from './overlay-controls';
import Overlay from './overlay';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import { MediaControl } from '../utils/media-control';
import { unlock } from '../lock-unlock';
import { getDimensionResetAttributes } from '../utils/style-state';
import type {
	AttachmentMedia,
	PostFeaturedImageAttributes,
	PostFeaturedImageContext,
} from './types';

const ALLOWED_MEDIA_TYPES = [ 'image' ];
const { ResolutionTool } = unlock( blockEditorPrivateApis );

const hasDimensionValue = ( value: string | undefined ): value is string =>
	value !== undefined && value !== null && value !== '';

function FeaturedImageResolutionTool( {
	image,
	value,
	onChange,
}: {
	image?: AttachmentMedia;
	value?: string;
	onChange: ( nextSizeSlug: string ) => void;
} ) {
	const { imageSizes } = useSelect( ( select ) => {
		const { getSettings } = select( blockEditorStore );
		return {
			imageSizes: getSettings().imageSizes as
				{ name: string; slug: string }[] | undefined,
		};
	}, [] );

	if ( ! imageSizes?.length ) {
		return null;
	}

	let imageSizeOptions = imageSizes
		.filter(
			( { slug } ) => image?.media_details?.sizes?.[ slug ]?.source_url
		)
		.map( ( { name, slug } ) => ( { value: slug, label: name } ) );

	// Check if post-thumbnail size exists (either in imageSizes or image media_details)
	const hasPostThumbnailSize =
		imageSizes.some( ( { slug } ) => slug === 'post-thumbnail' ) ||
		!! image?.media_details?.sizes?.[ 'post-thumbnail' ];

	// Modify the available resolution options based on whether post-thumbnail size is available.
	// See: https://github.com/WordPress/gutenberg/issues/70526
	if ( hasPostThumbnailSize ) {
		// If theme has post-thumbnail size:
		// Default -> '', Thumbnail -> thumbnail, Medium -> medium, Full Size -> full
		imageSizeOptions = [
			{ value: '', label: __( 'Default' ) },
			...imageSizeOptions,
		];
	} else {
		// If theme does not have post-thumbnail size:
		// Thumbnail -> thumbnail, Medium -> medium, Full Size -> ''
		imageSizeOptions = imageSizeOptions.map( ( option ) => {
			if ( option.value === 'full' ) {
				return { ...option, value: '' };
			}
			return option;
		} );
	}

	return (
		<ResolutionTool
			value={ value }
			defaultValue=""
			options={ imageSizeOptions }
			onChange={ onChange }
		/>
	);
}

export default function PostFeaturedImageEdit( {
	clientId,
	attributes,
	setAttributes,
	isSelected,
	context: { postId, postType: postTypeSlug, queryId },
}: BlockEditProps< PostFeaturedImageAttributes > & {
	context: PostFeaturedImageContext;
} ) {
	const isDescendentOfQueryLoop = Number.isFinite( queryId );
	const {
		isLink,
		aspectRatio,
		height,
		width,
		scale,
		sizeSlug,
		rel,
		linkTarget,
		useFirstImageFromPost,
	} = attributes;
	// Outside a Query Loop the post content is usually on the page, so the
	// fallback would show that image twice. Keep the toggle while it is on, so
	// it can be turned off.
	const canUseFirstImageFromPost =
		isDescendentOfQueryLoop || !! useFirstImageFromPost;
	const [ temporaryURL, setTemporaryURL ] = useState< string | undefined >();

	const [ storedFeaturedImage, setFeaturedImage ] = useEntityProp< number >(
		'postType',
		postTypeSlug!,
		'featured_media',
		postId
	);

	// A post with unsaved edits stores its content as a function of its blocks.
	const [ postContent ] = useEntityProp<
		string | ( ( args: { blocks?: Block[] } ) => string )
	>( 'postType', postTypeSlug!, 'content', postId );
	const [ postBlocks ] = useEntityProp< Block[] | undefined >(
		'postType',
		postTypeSlug!,
		'blocks',
		postId
	);

	const featuredImage = storedFeaturedImage || undefined;

	// The front end shows the first `<img>` in the post content, whatever block
	// wraps it, with that tag's own `src`. Match it rather than resolving an
	// attachment, which an image inserted by URL does not have.
	const fallbackImage = useMemo( () => {
		if ( storedFeaturedImage || ! useFirstImageFromPost ) {
			return;
		}
		const content =
			typeof postContent === 'function'
				? postContent( { blocks: postBlocks } )
				: postContent;
		if ( ! content ) {
			return;
		}
		const img = new window.DOMParser()
			.parseFromString( content, 'text/html' )
			.querySelector( 'img' );
		const src = img?.getAttribute( 'src' );
		if ( ! img || ! src ) {
			return;
		}
		return { src, alt: img.getAttribute( 'alt' ) ?? '' };
	}, [
		storedFeaturedImage,
		useFirstImageFromPost,
		postContent,
		postBlocks,
	] );

	const {
		media,
		postType,
		postPermalink,
		selectedStyleState,
		hasSelectedStyleState,
	} = useSelect(
		( select ) => {
			const { getEntityRecord, getPostType, getEditedEntityRecord } =
				select( coreStore );
			const { getSelectedBlockStyleState, hasSelectedBlockStyleState } =
				select( blockEditorStore );
			return {
				media: ( featuredImage
					? getEntityRecord(
							'postType',
							'attachment',
							featuredImage,
							{
								context: 'view',
							}
						)
					: undefined ) as AttachmentMedia | undefined,
				postType: postTypeSlug ? getPostType( postTypeSlug ) : null,
				postPermalink: (
					getEditedEntityRecord(
						'postType',
						postTypeSlug!,
						postId!
					) as { link?: string } | undefined
				 )?.link,
				selectedStyleState: getSelectedBlockStyleState( clientId ),
				hasSelectedStyleState: hasSelectedBlockStyleState( clientId ),
			};
		},
		[ clientId, featuredImage, postTypeSlug, postId ]
	);

	// Named as the post sidebar names it, by the post type's own label.
	const setFeaturedImageLabel =
		postType?.labels?.set_featured_image || __( 'Set featured image' );

	const mediaUrl =
		( sizeSlug
			? media?.media_details?.sizes?.[ sizeSlug ]?.source_url
			: undefined ) || media?.source_url;

	const blockProps = useBlockProps( {
		className: clsx( {
			'is-transient': temporaryURL,
		} ),
	} );
	const styleAttributes = attributes as Parameters<
		typeof useBorderProps
	>[ 0 ];
	const borderProps = useBorderProps( styleAttributes );
	const shadowProps = getShadowClassesAndStyles( styleAttributes );
	const blockEditingMode = useBlockEditingMode();
	const aspectRatioStyle = aspectRatio === 'auto' ? undefined : aspectRatio;

	const defaultHeight = hasDimensionValue( width ) ? 'auto' : undefined;
	const defaultWidth = aspectRatio ? '100%' : undefined;
	const dimensionHeight = hasDimensionValue( height )
		? height
		: defaultHeight;
	const dimensionWidth = hasDimensionValue( width ) ? width : defaultWidth;

	const placeholder = ( content?: ReactNode ) => {
		return (
			<Placeholder
				className={ clsx(
					'block-editor-media-placeholder',
					{
						// Width alone doesn't set a height, so it keeps the default min-height.
						'has-custom-size':
							hasDimensionValue( height ) || !! aspectRatioStyle,
					},
					borderProps.className
				) }
				withIllustration
				style={ {
					aspectRatio: aspectRatioStyle,
					height: dimensionHeight,
					width: dimensionWidth,
					...borderProps.style,
					...shadowProps.style,
				} }
			>
				{ content }
			</Placeholder>
		);
	};

	const onSelectImage = ( value: { id?: number; url?: string } ) => {
		if ( value?.id ) {
			setFeaturedImage( value.id );
		}

		if ( value?.url && isBlobURL( value.url ) ) {
			setTemporaryURL( value.url );
		}
	};

	// On reset image
	const onResetImage = () => {
		setAttributes( {
			isLink: false,
			linkTarget: '_self',
			rel: '',
			sizeSlug: undefined,
		} );
		setFeaturedImage( 0 );
	};

	// Reset temporary url when media is available.
	if ( mediaUrl && temporaryURL ) {
		setTemporaryURL( undefined );
	}

	const { createErrorNotice } = useDispatch( noticesStore );
	const onUploadError = ( message: string ) => {
		createErrorNotice( message, { type: 'snackbar' } );
		setTemporaryURL( undefined );
	};

	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	/*
	 * Only where the block shows this post's own featured image: not in a
	 * Query Loop, nor without a post, as in a template. Rendered whether or not
	 * an image has been set, so that the block in its setup state can be given
	 * one from the toolbar and the inspector as well as from the placeholder.
	 *
	 * Keyed, so that the placeholder and the image share one toolbar and one
	 * panel, and keep focus when an image is added or reset.
	 */
	const canSetFeaturedImage = ! isDescendentOfQueryLoop && !! postId;

	const mediaToolbar = canSetFeaturedImage && (
		<BlockControls key="media-toolbar" group="other">
			<MediaReplaceFlow
				mediaId={ featuredImage }
				mediaURL={ mediaUrl || fallbackImage?.src }
				allowedTypes={ ALLOWED_MEDIA_TYPES }
				accept="image/*"
				onSelect={ onSelectImage }
				onError={ onUploadError }
				// A fallback is not a featured image, so there is nothing to reset.
				onReset={ media ? onResetImage : undefined }
				name={
					featuredImage || temporaryURL
						? __( 'Replace' )
						: setFeaturedImageLabel
				}
			/>
		</BlockControls>
	);

	const mediaInspectorPanel = canSetFeaturedImage && isSelected && (
		<InspectorControls key="media-inspector-panel" group="content">
			<ToolsPanel
				label={ __( 'Media' ) }
				resetAll={ onResetImage }
				dropdownMenuProps={ dropdownMenuProps }
			>
				<ToolsPanelItem
					label={ __( 'Featured image' ) }
					hasValue={ () => !! featuredImage }
					onDeselect={ onResetImage }
					isShownByDefault
				>
					<MediaControl
						mediaId={ featuredImage }
						mediaUrl={ mediaUrl }
						filename={
							media?.source_url
								? getFilename( media.source_url )
								: undefined
						}
						allowedTypes={ ALLOWED_MEDIA_TYPES }
						onSelect={ onSelectImage }
						onError={ onUploadError }
						onReset={ onResetImage }
						isUploading={ !! temporaryURL }
						emptyLabel={ setFeaturedImageLabel }
					/>
				</ToolsPanelItem>
			</ToolsPanel>
		</InspectorControls>
	);

	const controls = blockEditingMode === 'default' && (
		<>
			<InspectorControls group="color">
				<OverlayControls
					attributes={ attributes }
					setAttributes={ setAttributes }
					clientId={ clientId }
				/>
			</InspectorControls>
			<InspectorControls
				group="dimensions"
				resetAllFilter={ ( attrs ) => {
					return getDimensionResetAttributes( {
						attributes: attrs,
						selectedState: selectedStyleState,
						hasSelectedStyleState,
						keys: [ 'aspectRatio', 'height', 'objectFit', 'width' ],
						defaultAttributes: {
							aspectRatio: undefined,
							height: undefined,
							scale: undefined,
							width: undefined,
						},
					} );
				} }
			>
				<DimensionControls
					clientId={ clientId }
					attributes={ attributes }
					setAttributes={ setAttributes }
					media={ media }
					selectedStyleState={ selectedStyleState }
					hasSelectedStyleState={ hasSelectedStyleState }
				/>
			</InspectorControls>
			{ ( featuredImage ||
				fallbackImage ||
				isDescendentOfQueryLoop ||
				canUseFirstImageFromPost ||
				! postId ) && (
				<InspectorControls>
					<ToolsPanel
						label={ __( 'Settings' ) }
						resetAll={ () => {
							setAttributes( {
								isLink: false,
								linkTarget: '_self',
								rel: '',
								sizeSlug: undefined,
								useFirstImageFromPost: false,
							} );
						} }
						dropdownMenuProps={ dropdownMenuProps }
					>
						<ToolsPanelItem
							label={
								postType?.labels?.singular_name
									? sprintf(
											// translators: %s: Name of the post type e.g: "post".
											__( 'Link to %s' ),
											postType.labels.singular_name
										)
									: __( 'Link to post' )
							}
							isShownByDefault
							hasValue={ () => !! isLink }
							onDeselect={ () =>
								setAttributes( {
									isLink: false,
								} )
							}
						>
							<ToggleControl
								label={ __( 'Make image a link' ) }
								onChange={ () =>
									setAttributes( { isLink: ! isLink } )
								}
								checked={ isLink }
							/>
						</ToolsPanelItem>

						{ isLink && (
							<ToolsPanelItem
								label={ __( 'Open in new tab' ) }
								isShownByDefault
								hasValue={ () => '_self' !== linkTarget }
								onDeselect={ () =>
									setAttributes( {
										linkTarget: '_self',
									} )
								}
							>
								<ToggleControl
									label={ __( 'Open in new tab' ) }
									onChange={ ( value ) =>
										setAttributes( {
											linkTarget: value
												? '_blank'
												: '_self',
										} )
									}
									checked={ linkTarget === '_blank' }
								/>
							</ToolsPanelItem>
						) }
						{ isLink && (
							<ToolsPanelItem
								label={ __( 'Link relation' ) }
								isShownByDefault
								hasValue={ () => !! rel }
								onDeselect={ () =>
									setAttributes( {
										rel: '',
									} )
								}
							>
								<TextControl
									label={ __( 'Link relation' ) }
									help={ createInterpolateElement(
										__(
											'The <a>Link Relation</a> attribute defines the relationship between a linked resource and the current document.'
										),
										{
											a: (
												// @ts-expect-error `createInterpolateElement` fills in the children.
												<ExternalLink href="https://developer.mozilla.org/docs/Web/HTML/Attributes/rel" />
											),
										}
									) }
									value={ rel }
									onChange={ ( newRel ) =>
										setAttributes( { rel: newRel } )
									}
								/>
							</ToolsPanelItem>
						) }
						{ canUseFirstImageFromPost && (
							<ToolsPanelItem
								label={ __( 'Feature the first image' ) }
								isShownByDefault
								hasValue={ () => !! useFirstImageFromPost }
								onDeselect={ () =>
									setAttributes( {
										useFirstImageFromPost: false,
									} )
								}
							>
								<ToggleControl
									label={ __( 'Feature the first image' ) }
									help={ __(
										'Show the first image in the post content when a post has no featured image.'
									) }
									onChange={ ( value ) =>
										setAttributes( {
											useFirstImageFromPost: value,
										} )
									}
									checked={ !! useFirstImageFromPost }
								/>
							</ToolsPanelItem>
						) }
						{ !! media && (
							<FeaturedImageResolutionTool
								image={ media }
								value={ sizeSlug || '' }
								onChange={ ( nextSizeSlug ) =>
									setAttributes( {
										sizeSlug:
											nextSizeSlug === ''
												? undefined
												: nextSizeSlug,
									} )
								}
							/>
						) }
					</ToolsPanel>
				</InspectorControls>
			) }
		</>
	);

	let image;

	/**
	 * A Post Featured Image block should not have image replacement
	 * or upload options in the following cases:
	 * - Is placed in a Query Loop. This is a conscious decision to
	 * prevent content editing of different posts in Query Loop, and
	 * this could change in the future.
	 * - Is in a context where it does not have a postId (for example
	 * in a template or template part).
	 */
	if (
		! featuredImage &&
		! fallbackImage &&
		( isDescendentOfQueryLoop || ! postId )
	) {
		return (
			<>
				{ controls }
				<div { ...blockProps }>
					{ !! isLink ? (
						<a href={ postPermalink } target={ linkTarget }>
							{ placeholder() }
						</a>
					) : (
						placeholder()
					) }
					<Overlay
						attributes={ attributes }
						setAttributes={ setAttributes }
						clientId={ clientId }
					/>
				</div>
			</>
		);
	}

	const imageStyles: CSSProperties = {
		...borderProps.style,
		...shadowProps.style,
		aspectRatio: aspectRatioStyle,
		height: dimensionHeight,
		width: dimensionWidth,
		objectFit:
			height || aspectRatio
				? ( scale as CSSProperties[ 'objectFit' ] )
				: undefined,
	};

	/**
	 * When the post featured image block is placed in a context where:
	 * - It has a postId (for example in a single post)
	 * - It is not inside a query loop
	 * - It has no image assigned yet
	 * Then display the placeholder with the image upload option.
	 */
	const imageSrc = temporaryURL || mediaUrl || fallbackImage?.src;
	const imageAlt = media?.alt_text || fallbackImage?.alt;

	if ( ! featuredImage && ! fallbackImage && ! temporaryURL ) {
		image = (
			<MediaPlaceholder
				onSelect={ onSelectImage }
				accept="image/*"
				allowedTypes={ ALLOWED_MEDIA_TYPES }
				onError={ onUploadError }
				placeholder={ placeholder }
				mediaLibraryButton={ ( { open } ) => {
					return (
						<WCButton
							__next40pxDefaultSize
							icon={ upload }
							variant="primary"
							label={ setFeaturedImageLabel }
							showTooltip
							tooltipPosition="top center"
							onClick={ () => {
								open();
							} }
						/>
					);
				} }
			/>
		);
	} else {
		// We have a Featured image so show a Placeholder if is loading.
		image = ! imageSrc ? (
			placeholder()
		) : (
			<>
				<img
					className={ borderProps.className }
					src={ imageSrc }
					alt={
						imageAlt
							? sprintf(
									// translators: %s: The image's alt text.
									__( 'Featured image: %s' ),
									imageAlt
								)
							: __( 'Featured image' )
					}
					style={ imageStyles }
				/>
				{ temporaryURL && <WCSpinner /> }
			</>
		);
	}

	/**
	 * When the post featured image block:
	 * - Has an image assigned
	 * - Is not inside a query loop
	 * Then display the image and the image replacement option.
	 */
	return (
		<>
			{ mediaToolbar }
			{ mediaInspectorPanel }
			{ ! temporaryURL && controls }
			<figure { ...blockProps }>
				{ /* Wrap the image in an <a> to pick up the theme's inherited link styles. Never wrap the placeholder, since its buttons must not sit inside an anchor. */ }
				{ !! isLink &&
				( featuredImage || fallbackImage || temporaryURL ) ? (
					<a href={ postPermalink } target={ linkTarget }>
						{ image }
					</a>
				) : (
					image
				) }
				<Overlay
					attributes={ attributes }
					setAttributes={ setAttributes }
					clientId={ clientId }
				/>
			</figure>
		</>
	);
}
