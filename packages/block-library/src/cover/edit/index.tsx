import clsx from 'clsx';
import { useEntityProp, store as coreStore } from '@wordpress/core-data';
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import {
	Placeholder,
	SandBox,
	Spinner as WCSpinner,
	__experimentalParseQuantityAndUnitFromRawValue as parseQuantityAndUnitFromRawValue,
} from '@wordpress/components';
import {
	compose,
	useEvent,
	useMergeRefs,
	useReducedMotion,
	useResizeObserver,
} from '@wordpress/compose';
import {
	withColors,
	ColorPalette,
	useBlockProps,
	useInnerBlocksProps,
	__experimentalUseGradient,
	store as blockEditorStore,
	useBlockEditingMode,
	useSettings,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { __ } from '@wordpress/i18n';
import { useSelect, useDispatch, useRegistry } from '@wordpress/data';
import { createBlocksFromInnerBlocksTemplate } from '@wordpress/blocks';
import type { BlockEditProps } from '@wordpress/blocks';
import { isBlobURL } from '@wordpress/blob';
import type { ComponentType, RefObject } from 'react';
import { store as noticesStore } from '@wordpress/notices';
import { getProtocol, prependHTTPS } from '@wordpress/url';
import {
	attributesFromMedia,
	IMAGE_BACKGROUND_TYPE,
	VIDEO_BACKGROUND_TYPE,
	EMBED_VIDEO_BACKGROUND_TYPE,
	dimRatioToClass,
	isContentPositionCenter,
	getPositionClassName,
	mediaPosition,
} from '../shared';
import getMediaTypeFromUrl from './get-media-type-from-url';
import CoverInspectorControls from './inspector-controls';
import CoverBlockControls from './block-controls';
import CoverPlaceholder from './cover-placeholder';
import ResizableCoverPopover from './resizable-cover-popover';
import { useCoverMinHeight } from './min-height-style-state';
import {
	getMediaColor,
	getVideoFrameColor,
	compositeIsDark,
	DEFAULT_BACKGROUND_COLOR,
	DEFAULT_OVERLAY_COLOR,
} from './color-utils';
import { DEFAULT_MEDIA_SIZE_SLUG } from '../constants';
import {
	getAllowedVideoProviders,
	getBackgroundEmbedHtml,
	getVideoEmbedProvider,
} from '../embed-video-utils';
import EmbedVideoUrlInput from './embed-video-url-input';
import { unlock } from '../../lock-unlock';
import type { CoverAttributes, CoverEditProps, CoverMedia } from '../types';

const { openMediaEditorModalKey } = unlock( blockEditorPrivateApis );

function getInnerBlocksTemplate(
	attributes: Record< string, unknown >
): [ string, Record< string, unknown > ][] {
	return [
		[
			'core/paragraph',
			{
				style: {
					typography: {
						textAlign: 'center',
					},
				},
				placeholder: __( 'Write title…' ),
				...attributes,
			},
		],
	];
}

/**
 * Is the URL a temporary blob URL? A blob URL is one that is used temporarily while
 * the media (image or video) is being uploaded and will not have an id allocated yet.
 *
 * @param id  The id of the media.
 * @param url The url of the media.
 *
 * @return Is the URL a Blob URL.
 */
const isTemporaryMedia = ( id?: number, url?: string ): boolean =>
	! id && isBlobURL( url );

/**
 * Gets the pixel size of a CSS length unit in the element's document.
 *
 * @param element Element used to resolve the unit.
 * @param unit    CSS length unit.
 * @return Pixels per unit, if it can be resolved.
 */
function getPixelsPerUnit(
	element: HTMLElement | null | undefined,
	unit: string
): number | undefined {
	if ( ! element ) {
		return undefined;
	}
	const view = element.ownerDocument.defaultView;
	if ( ! view ) {
		return undefined;
	}

	switch ( unit ) {
		case 'px':
			return 1;
		case 'em':
			return parseFloat( view.getComputedStyle( element ).fontSize );
		case 'rem':
			return parseFloat(
				view.getComputedStyle( element.ownerDocument.documentElement )
					.fontSize
			);
		case 'vw':
			return view.innerWidth / 100;
		case 'vh':
			return view.innerHeight / 100;
		default:
			return undefined;
	}
}

function CoverEdit( {
	attributes,
	clientId,
	isSelected,
	overlayColor,
	setAttributes,
	setOverlayColor,
	toggleSelection,
	context: { postId, postType },
}: CoverEditProps ) {
	const {
		contentPosition,
		id,
		url: originalUrl,
		backgroundType: originalBackgroundType,
		useFeaturedImage,
		dimRatio,
		focalPoint,
		hasParallax,
		isDark,
		isRepeated,
		style,
		alt,
		allowedBlocks,
		templateLock,
		tagName: TagName = 'div',
		isUserOverlayColor,
		sizeSlug,
		poster,
		allowedVideoProviders,
	} = attributes;

	const [ featuredImage ] = useEntityProp(
		'postType',
		postType!,
		'featured_media',
		postId
	);
	const { getSettings } = useSelect( blockEditorStore );
	const openMediaEditorModal = useSelect(
		( select ) =>
			(
				select( blockEditorStore ).getSettings() as Record<
					string | symbol,
					| ( ( args: {
							id: number;
							onClose: () => void;
							onUndo: () => void;
							onUpdate: ( media: {
								id?: number;
								url?: string;
							} ) => Promise< void >;
					  } ) => void )
					| undefined
				>
			 )[ openMediaEditorModalKey ],
		[]
	);
	const isPreviewMode = useSelect(
		( select ) => select( blockEditorStore ).getSettings().isPreviewMode,
		[]
	);

	const { __unstableMarkNextChangeAsNotPersistent, replaceInnerBlocks } =
		useDispatch( blockEditorStore );
	const registry = useRegistry();

	// Reads the latest values after async operations (e.g. getMediaColor),
	// avoiding stale values that could overwrite concurrent remote changes.
	const getLatestProps = useEvent( () => ( {
		attributes,
		overlayColor,
		setOverlayColor,
	} ) );

	const { media } = useSelect(
		( select ) => {
			return {
				media:
					featuredImage && useFeaturedImage
						? ( select( coreStore ).getEntityRecord(
								'postType',
								'attachment',
								featuredImage as number,
								{
									context: 'view',
								}
							) as CoverMedia | undefined )
						: undefined,
			};
		},
		[ featuredImage, useFeaturedImage ]
	);
	const mediaUrl =
		media?.media_details?.sizes?.[ sizeSlug! ]?.source_url ??
		media?.source_url;

	// User can change the featured image outside of the block, but we still
	// need to update the block when that happens. This effect should only
	// run when the featured image changes in that case. All other cases are
	// handled in their respective callbacks. Previews skip it: they render
	// blocks they do not own.
	useEffect( () => {
		( async () => {
			if ( ! useFeaturedImage || isPreviewMode ) {
				return;
			}

			const averageBackgroundColor = await getMediaColor( mediaUrl );

			// Read latest values after await to avoid stale closures.
			const {
				attributes: currentAttrs,
				overlayColor: currentOverlay,
				setOverlayColor: currentSetOverlayColor,
			} = getLatestProps();

			let newOverlayColor = currentOverlay.color;
			if ( ! currentAttrs.isUserOverlayColor ) {
				newOverlayColor = averageBackgroundColor;
				__unstableMarkNextChangeAsNotPersistent();
				currentSetOverlayColor( newOverlayColor );
			}

			const newIsDark = compositeIsDark(
				currentAttrs.dimRatio,
				newOverlayColor,
				averageBackgroundColor
			);
			__unstableMarkNextChangeAsNotPersistent();
			setAttributes( {
				isDark: newIsDark,
				isUserOverlayColor: currentAttrs.isUserOverlayColor || false,
			} );
		} )();
		// Every dependency is stable, so the effect does not re-run after its
		// own writes. `setOverlayColor` is read through `getLatestProps`
		// because `withColors` rebuilds it on every attribute change.
	}, [
		mediaUrl,
		__unstableMarkNextChangeAsNotPersistent,
		setAttributes,
		useFeaturedImage,
		getLatestProps,
		isPreviewMode,
	] );

	// instead of destructuring the attributes
	// we define the url and background type
	// depending on the value of the useFeaturedImage flag
	// to preview in edit the dynamic featured image
	const url = useFeaturedImage
		? mediaUrl
		: // Ensure the url is not malformed due to sanitization through `wp_kses`.
			originalUrl?.replaceAll( '&amp;', '&' );
	const backgroundType = useFeaturedImage
		? IMAGE_BACKGROUND_TYPE
		: originalBackgroundType;
	const mediaElement = useRef< HTMLElement | null >( null );
	const videoSampleRef = useRef< { url: string; color?: string } >(
		undefined
	);

	const { createErrorNotice } = useDispatch( noticesStore );
	const { gradientClass, gradientValue } = __experimentalUseGradient();

	// Create the initial inner paragraph when the block gains a background
	// and has no content yet.
	const scaffoldInnerBlocks = () => {
		const {
			getBlocks,
			isBlockSelected,
			getSelectedBlocksInitialCaretPosition,
		} = registry.select( blockEditorStore );
		if ( getBlocks( clientId ).length > 0 ) {
			return;
		}
		// Check for fontSize support before we pass a fontSize attribute to
		// the innerBlocks.
		const [ fontSizes ] = unlock(
			registry.select( blockEditorStore )
		).getBlockSettings( clientId, 'typography.fontSizes' );
		const hasFontSizes = fontSizes?.length > 0;
		replaceInnerBlocks(
			clientId,
			createBlocksFromInnerBlocksTemplate(
				getInnerBlocksTemplate( {
					fontSize: hasFontSizes ? 'large' : undefined,
				} )
			),
			isBlockSelected( clientId ),
			getSelectedBlocksInitialCaretPosition()
		);
	};

	// Counts background changes, so that a URL still being probed for its media
	// type can tell whether the background was changed while it waited.
	const mediaChangeCountRef = useRef( 0 );

	const onSelectMedia = async ( newMedia: CoverMedia ) => {
		const changeCount = ++mediaChangeCountRef.current;
		// This also sets the type of a blob URL, such as an upload preview.
		const mediaAttributes = attributesFromMedia( newMedia );
		const isImage =
			mediaAttributes?.backgroundType === IMAGE_BACKGROUND_TYPE;
		const videoUrl =
			mediaAttributes?.backgroundType === VIDEO_BACKGROUND_TYPE
				? mediaAttributes.url?.replaceAll( '&amp;', '&' )
				: undefined;
		const sampledColor =
			videoUrl && videoSampleRef.current?.url === videoUrl
				? videoSampleRef.current.color
				: undefined;

		const averageBackgroundColor =
			sampledColor ??
			( await getMediaColor( isImage ? newMedia?.url : undefined ) );

		// Don't overwrite a background chosen while the color was sampled.
		if ( changeCount !== mediaChangeCountRef.current ) {
			return;
		}

		// Read latest values to avoid stale closures.
		const { attributes: currentAttrs, overlayColor: currentOverlay } =
			getLatestProps();

		let newOverlayColor = currentOverlay.color;
		if ( ! currentAttrs.isUserOverlayColor ) {
			newOverlayColor = averageBackgroundColor;
			setOverlayColor( newOverlayColor );
			// Fold next attribute change into the same undo level as the setOverlayColor above.
			__unstableMarkNextChangeAsNotPersistent();
		}

		// Only set a new dimRatio if there was no previous media selected
		// to avoid resetting to 50 if it has been explicitly set to 100.
		// See issue #52835 for context.
		const newDimRatio =
			currentAttrs.url === undefined && currentAttrs.dimRatio === 100
				? 50
				: currentAttrs.dimRatio;

		const newIsDark = compositeIsDark(
			newDimRatio,
			newOverlayColor,
			averageBackgroundColor
		);

		if ( backgroundType === IMAGE_BACKGROUND_TYPE && mediaAttributes?.id ) {
			const { imageDefaultSize } = getSettings() as {
				imageDefaultSize: string;
			};

			// Try to use the previous selected image size if it's available
			// otherwise try the default image size or fallback to full size.
			if (
				sizeSlug &&
				( newMedia?.sizes?.[ sizeSlug ] ||
					newMedia?.media_details?.sizes?.[ sizeSlug ] )
			) {
				mediaAttributes.sizeSlug = sizeSlug;
				mediaAttributes.url =
					newMedia?.sizes?.[ sizeSlug ]?.url ||
					newMedia?.media_details?.sizes?.[ sizeSlug ]?.source_url;
			} else if (
				newMedia?.sizes?.[ imageDefaultSize ] ||
				newMedia?.media_details?.sizes?.[ imageDefaultSize ]
			) {
				mediaAttributes.sizeSlug = imageDefaultSize;
				mediaAttributes.url =
					newMedia?.sizes?.[ imageDefaultSize ]?.url ||
					newMedia?.media_details?.sizes?.[ imageDefaultSize ]
						?.source_url;
			} else {
				mediaAttributes.sizeSlug = DEFAULT_MEDIA_SIZE_SLUG;
			}
		}

		// Once the selected video has loaded, replace the fallback with a frame sample.
		videoSampleRef.current = videoUrl
			? { url: videoUrl, color: sampledColor }
			: undefined;

		registry.batch( () => {
			setAttributes( {
				...mediaAttributes,
				focalPoint: undefined,
				useFeaturedImage: undefined,
				dimRatio: newDimRatio,
				isDark: newIsDark,
				isUserOverlayColor: currentAttrs.isUserOverlayColor || false,
			} );

			scaffoldInnerBlocks();
		} );
	};

	const sampleVideoFrame = useEvent( ( video: HTMLVideoElement ) => {
		if (
			! url ||
			video !== mediaElement.current ||
			video.currentSrc !== video.src
		) {
			return;
		}

		const color = getVideoFrameColor( video );
		if ( ! color ) {
			return;
		}

		const wasJustSelected =
			videoSampleRef.current?.url === url &&
			! videoSampleRef.current.color;
		videoSampleRef.current = { url, color };
		if ( ! wasJustSelected ) {
			return;
		}

		const newOverlayColor = isUserOverlayColor ? overlayColor.color : color;
		const newIsDark = compositeIsDark( dimRatio, newOverlayColor, color );
		registry.batch( () => {
			if ( newOverlayColor !== overlayColor.color ) {
				__unstableMarkNextChangeAsNotPersistent();
				setOverlayColor( newOverlayColor );
			}
			if ( newIsDark !== isDark ) {
				__unstableMarkNextChangeAsNotPersistent();
				setAttributes( { isDark: newIsDark } );
			}
		} );
	} );

	const onVideoLoadedData = ( video: HTMLVideoElement ) => {
		sampleVideoFrame( video );

		// loadeddata can fire before the browser presents a frame.
		// Try once more, using the current video and overlay settings.
		if ( ! videoSampleRef.current?.color ) {
			video.requestVideoFrameCallback?.( () =>
				sampleVideoFrame( video )
			);
		}
	};

	const getBackgroundColor = () => {
		if ( backgroundType === VIDEO_BACKGROUND_TYPE ) {
			return (
				( videoSampleRef.current?.url === url
					? videoSampleRef.current?.color
					: undefined ) ?? DEFAULT_BACKGROUND_COLOR
			);
		}
		return getMediaColor( url );
	};

	const onSelectURL = async ( enteredURL: string ) => {
		// Like the Image and Video blocks, treat a URL without a protocol,
		// such as `example.com/photo.jpg`, as HTTPS. Relative paths are kept.
		const trimmedURL = enteredURL.trim();
		const newURL = getProtocol( trimmedURL )
			? trimmedURL
			: prependHTTPS( trimmedURL );

		if ( ! newURL || newURL === url ) {
			return;
		}

		// A link to a page on a video provider, such as YouTube, is added as
		// an embed rather than loaded as a media file.
		const provider = getVideoEmbedProvider( newURL );
		if ( provider ) {
			if ( ! filteredVideoProviders.includes( provider ) ) {
				createErrorNotice(
					__(
						'Videos from this provider can’t be used as a background for this block. Try a link to a video file instead.'
					),
					{ type: 'snackbar' }
				);
				return;
			}

			onSelectEmbedUrl( newURL );
			return;
		}

		const changeCount = ++mediaChangeCountRef.current;
		const type = await getMediaTypeFromUrl( newURL );

		// Don't overwrite a background chosen while the URL was being probed.
		if ( changeCount !== mediaChangeCountRef.current ) {
			return;
		}

		await onSelectMedia( { url: newURL, type } );
	};

	const onClearMedia = () => {
		mediaChangeCountRef.current++;
		videoSampleRef.current = undefined;
		let newOverlayColor = overlayColor.color;

		// Skip for embeds, which never auto-assign an overlay color; otherwise
		// the non-persistent flag lands on the media reset itself (unsaveable).
		if ( ! isUserOverlayColor && overlayColor.color ) {
			newOverlayColor = DEFAULT_OVERLAY_COLOR;
			setOverlayColor( undefined );
			// Fold next attribute change into the same undo level as the setOverlayColor above.
			__unstableMarkNextChangeAsNotPersistent();
		}

		const newIsDark = compositeIsDark(
			dimRatio,
			newOverlayColor,
			DEFAULT_BACKGROUND_COLOR
		);

		setAttributes( {
			url: undefined,
			id: undefined,
			backgroundType: undefined,
			focalPoint: undefined,
			hasParallax: undefined,
			isRepeated: undefined,
			useFeaturedImage: undefined,
			isDark: newIsDark,
		} );
	};

	const onSetOverlayColor = async ( newOverlayColor?: string ) => {
		const averageBackgroundColor = await getBackgroundColor();

		// Read latest dimRatio after await to avoid stale closure.
		const { attributes: currentAttrs } = getLatestProps();

		const newIsDark = compositeIsDark(
			currentAttrs.dimRatio,
			newOverlayColor,
			averageBackgroundColor
		);

		setOverlayColor( newOverlayColor );
		// Fold next attribute change into the same undo level as the setOverlayColor above.
		__unstableMarkNextChangeAsNotPersistent();

		registry.batch( () => {
			setAttributes( {
				isUserOverlayColor: true,
				isDark: newIsDark,
			} );

			// Skip when the color is cleared: that returns the block to its
			// placeholder, which only renders while there is no content.
			if ( newOverlayColor ) {
				scaffoldInnerBlocks();
			}
		} );
	};

	const onUpdateDimRatio = async ( newDimRatio?: number ) => {
		const averageBackgroundColor = await getBackgroundColor();

		// Read latest overlayColor after await to avoid stale closure.
		const { overlayColor: currentOverlay } = getLatestProps();

		const newIsDark = compositeIsDark(
			newDimRatio,
			currentOverlay.color,
			averageBackgroundColor
		);

		setAttributes( {
			dimRatio: newDimRatio!,
			isDark: newIsDark,
		} );
	};

	const onUploadError = ( message: string ) => {
		createErrorNotice( message, { type: 'snackbar' } );
	};

	const onSelectEmbedUrl = ( embedUrl: string ) => {
		mediaChangeCountRef.current++;
		// Only set a new dimRatio if there was no previous media selected
		// to avoid resetting to 50 if it has been explicitly set to 100.
		const newDimRatio =
			originalUrl === undefined && dimRatio === 100 ? 50 : dimRatio;

		// Set initial attributes with URL
		setAttributes( {
			url: embedUrl,
			backgroundType: EMBED_VIDEO_BACKGROUND_TYPE,
			dimRatio: newDimRatio,
			id: undefined,
			focalPoint: undefined,
			hasParallax: undefined,
			isRepeated: undefined,
			useFeaturedImage: undefined,
		} );
	};

	// Fetch embed preview for embed videos
	const { embedPreview, isFetchingEmbed } = useSelect(
		( select ) => {
			if ( backgroundType !== EMBED_VIDEO_BACKGROUND_TYPE || ! url ) {
				return {
					embedPreview: undefined,
					isFetchingEmbed: false,
				};
			}

			const { getEmbedPreview, isRequestingEmbedPreview } =
				select( coreStore );

			return {
				embedPreview: getEmbedPreview( url ),
				isFetchingEmbed: isRequestingEmbedPreview( url ),
			};
		},
		[ url, backgroundType ]
	);

	const prefersReducedMotion = useReducedMotion();

	// Compute embed HTML for editor display via SandBox
	const embedHtml = useMemo( () => {
		if (
			backgroundType !== EMBED_VIDEO_BACKGROUND_TYPE ||
			! embedPreview?.html
		) {
			return null;
		}
		return getBackgroundEmbedHtml( embedPreview.html, {
			autoplay: ! prefersReducedMotion,
		} );
	}, [ embedPreview, backgroundType, prefersReducedMotion ] );

	// Set while the media editor has pointed the cover at a freshly
	// generated file the browser hasn't finished loading; cleared by the
	// background <img> load/error handlers (or immediately after
	// setAttributes for CSS backgrounds, which never fire load events).
	const [ isSwappingMedia, setIsSwappingMedia ] = useState( false );

	// Shared by the toolbar and the inspector, which both offer the embed.
	const [ isEmbedUrlInputOpen, setIsEmbedUrlInputOpen ] = useState( false );
	const filteredVideoProviders = getAllowedVideoProviders(
		allowedVideoProviders
	);
	const openEmbedUrlInput = filteredVideoProviders.length
		? () => setIsEmbedUrlInputOpen( true )
		: undefined;

	const isUploadingMedia = isTemporaryMedia( id, url );

	const isImageBackground = IMAGE_BACKGROUND_TYPE === backgroundType;
	const isVideoBackground = VIDEO_BACKGROUND_TYPE === backgroundType;
	const isEmbedVideoBackground =
		EMBED_VIDEO_BACKGROUND_TYPE === backgroundType;

	const blockEditingMode = useBlockEditingMode();
	const hasNonContentControls = blockEditingMode === 'default';

	const [ resizeListener, { height, width } ] = useResizeObserver();
	const [ isMinHeightEnabled ] = useSettings( 'dimensions.minHeight' ) as [
		boolean,
	];
	const {
		minHeight,
		hasAspectRatio,
		setMinHeight: setStateMinHeight,
	} = useCoverMinHeight( clientId, style, setAttributes );
	const resizableBoxDimensions = useMemo( () => {
		const [ quantity, unit ] = parseQuantityAndUnitFromRawValue(
			minHeight ?? ''
		);
		return {
			height: unit === 'px' && quantity ? quantity : 'auto',
			width: 'auto',
		};
	}, [ minHeight ] );

	const isImgElement = ! ( hasParallax || isRepeated );

	const backgroundImage = url ? `url(${ url })` : undefined;

	const backgroundPosition = mediaPosition( focalPoint );

	const bgStyle = { backgroundColor: overlayColor.color };
	const mediaStyle = {
		objectPosition:
			focalPoint && isImgElement
				? mediaPosition( focalPoint )
				: undefined,
	};

	const hasBackground = !! ( url || overlayColor.color || gradientValue );

	const hasInnerBlocks = useSelect(
		( select ) =>
			select( blockEditorStore ).getBlock( clientId )!.innerBlocks
				.length > 0,
		[ clientId ]
	);

	const ref = useRef< HTMLElement >( null );
	const resizeUnitRef = useRef( { unit: 'px', pixelsPerUnit: 1 } );
	// State, not a ref, so that the element is there on the next render.
	const [ dropZoneElement, setDropZoneElement ] =
		useState< HTMLElement | null >( null );
	const blockProps = useBlockProps( {
		ref: useMergeRefs( [ ref, setDropZoneElement ] ),
	} );

	const innerBlocksProps = useInnerBlocksProps(
		{
			className: 'wp-block-cover__inner-container',
		},
		{
			allowedBlocks,
			templateLock,
			dropZoneElement,
		}
	);

	const editMediaButtonRef = useRef< HTMLButtonElement >( null );

	// `autoPlay` only applies when the video loads, so pause a video that is
	// already playing when the user turns on reduced motion.
	useEffect( () => {
		if ( prefersReducedMotion && isVideoBackground ) {
			( mediaElement.current as HTMLVideoElement | null )?.pause();
		}
	}, [ prefersReducedMotion, isVideoBackground ] );
	const currentSettings = {
		isVideoBackground,
		isImageBackground,
		mediaElement,
		hasInnerBlocks,
		url,
		isImgElement,
		overlayColor,
	};

	const openCoverMediaEditorModal = useCallback( () => {
		if ( ! id || ! openMediaEditorModal ) {
			return;
		}

		const previousImage = { id, url: getLatestProps().attributes.url };
		let isUndone = false;
		openMediaEditorModal( {
			id,
			onClose: () => {
				editMediaButtonRef.current?.focus();
			},
			onUndo: () => {
				isUndone = true;
				setIsSwappingMedia( false );
				setAttributes( previousImage );
			},
			onUpdate: async ( { id: newId, url: newUrl } ) => {
				if ( typeof newId !== 'number' ) {
					return;
				}

				if ( newId !== id && newUrl ) {
					setIsSwappingMedia( true );
				}

				const nextAttributes: Partial< CoverAttributes > = {
					id: newId,
					backgroundType: IMAGE_BACKGROUND_TYPE,
					...( newUrl ? { url: newUrl } : {} ),
					...( newId !== id
						? { sizeSlug: DEFAULT_MEDIA_SIZE_SLUG }
						: {} ),
				};

				if ( newUrl ) {
					const averageBackgroundColor =
						await getMediaColor( newUrl );
					// Snackbar Undo can run while the image color is loading.
					if ( isUndone ) {
						return;
					}

					// Read latest values after await to avoid stale closures.
					const {
						attributes: currentAttrs,
						overlayColor: currentOverlay,
					} = getLatestProps();

					let newOverlayColor = currentOverlay.color;
					if ( ! currentAttrs.isUserOverlayColor ) {
						newOverlayColor = averageBackgroundColor;
						setOverlayColor( newOverlayColor );
						// Fold next attribute change into the same undo level as the setOverlayColor above.
						__unstableMarkNextChangeAsNotPersistent();
					}

					nextAttributes.isDark = compositeIsDark(
						currentAttrs.dimRatio,
						newOverlayColor,
						averageBackgroundColor
					);
					nextAttributes.isUserOverlayColor =
						currentAttrs.isUserOverlayColor || false;
				}

				setAttributes( nextAttributes );

				// A CSS background (parallax/repeated) renders as a div and
				// never fires a load event; getMediaColor already fetched
				// the file, so the swap is done once attributes are set.
				const {
					hasParallax: currentHasParallax,
					isRepeated: currentIsRepeated,
				} = getLatestProps().attributes;
				if ( currentHasParallax || currentIsRepeated ) {
					setIsSwappingMedia( false );
				}
			},
		} );
	}, [
		id,
		getLatestProps,
		openMediaEditorModal,
		setAttributes,
		setOverlayColor,
		__unstableMarkNextChangeAsNotPersistent,
	] );

	const showEditMediaButton =
		hasNonContentControls &&
		! useFeaturedImage &&
		isImageBackground &&
		!! id &&
		!! url &&
		! isUploadingMedia &&
		!! openMediaEditorModal;

	const toggleUseFeaturedImage = async () => {
		const changeCount = ++mediaChangeCountRef.current;
		const newUseFeaturedImage = ! useFeaturedImage;

		const averageBackgroundColor = newUseFeaturedImage
			? await getMediaColor( mediaUrl )
			: DEFAULT_BACKGROUND_COLOR;

		// Don't overwrite a background chosen while the color was sampled.
		if ( changeCount !== mediaChangeCountRef.current ) {
			return;
		}

		// Read latest values after await to avoid stale closures.
		const { attributes: currentAttrs, overlayColor: currentOverlay } =
			getLatestProps();

		const newOverlayColor = ! currentAttrs.isUserOverlayColor
			? averageBackgroundColor
			: currentOverlay.color;

		if ( ! currentAttrs.isUserOverlayColor ) {
			if ( newUseFeaturedImage ) {
				setOverlayColor( newOverlayColor );
			} else {
				setOverlayColor( undefined );
			}
			// Fold next attribute change into the same undo level as the setOverlayColor above.
			__unstableMarkNextChangeAsNotPersistent();
		}

		const newDimRatio =
			currentAttrs.dimRatio === 100 ? 50 : currentAttrs.dimRatio;
		const newIsDark = compositeIsDark(
			newDimRatio,
			newOverlayColor,
			averageBackgroundColor
		);

		registry.batch( () => {
			setAttributes( {
				id: undefined,
				url: undefined,
				useFeaturedImage: newUseFeaturedImage,
				dimRatio: newDimRatio,
				backgroundType: useFeaturedImage
					? IMAGE_BACKGROUND_TYPE
					: undefined,
				isDark: newIsDark,
			} );

			// Skip when the featured image is disabled: that can return the
			// block to its placeholder, which only renders while there is no
			// content.
			if ( newUseFeaturedImage ) {
				scaffoldInnerBlocks();
			}
		} );
	};

	const blockControls = (
		<CoverBlockControls
			attributes={ attributes }
			setAttributes={ setAttributes }
			onSelectMedia={ onSelectMedia }
			onSelectURL={ onSelectURL }
			onOpenEmbedUrlInput={ openEmbedUrlInput }
			currentSettings={ currentSettings }
			toggleUseFeaturedImage={ toggleUseFeaturedImage }
			onClearMedia={ onClearMedia }
			blockEditingMode={ blockEditingMode }
			onEditMedia={ openCoverMediaEditorModal }
			editMediaButtonRef={ editMediaButtonRef }
			showEditMediaButton={ showEditMediaButton }
			isEditMediaDisabled={ isSwappingMedia }
		/>
	);

	const inspectorControls = (
		<CoverInspectorControls
			attributes={ attributes }
			setAttributes={ setAttributes }
			clientId={ clientId }
			setOverlayColor={ onSetOverlayColor }
			coverRef={ ref }
			currentSettings={ currentSettings }
			onSelectMedia={ onSelectMedia }
			onUploadError={ onUploadError }
			toggleUseFeaturedImage={ toggleUseFeaturedImage }
			updateDimRatio={ onUpdateDimRatio }
			onClearMedia={ onClearMedia }
			onSelectURL={ onSelectURL }
			onOpenEmbedUrlInput={ openEmbedUrlInput }
			featuredImage={ media }
			isSelected={ isSelected }
		/>
	);

	const embedVideoUrlInput = isEmbedUrlInputOpen && (
		<EmbedVideoUrlInput
			onSubmit={ onSelectEmbedUrl }
			onClose={ () => setIsEmbedUrlInputOpen( false ) }
			initialUrl={ isEmbedVideoBackground ? url : '' }
			allowedVideoProviders={ filteredVideoProviders }
		/>
	);

	const setMinHeight = ( pixelHeight?: number ) => {
		const { unit, pixelsPerUnit } = resizeUnitRef.current;
		const value =
			pixelHeight === undefined
				? undefined
				: Number( ( pixelHeight / pixelsPerUnit ).toFixed( 2 ) );
		setStateMinHeight(
			value === undefined ? undefined : `${ value }${ unit }`
		);
	};

	const resizableCoverProps = {
		className: 'block-library-cover__resize-container',
		clientId,
		height,
		minHeight,
		onResizeStart: () => {
			const [ , minHeightUnit = 'px' ] =
				parseQuantityAndUnitFromRawValue( minHeight );
			// The resize handle can be outside the canvas iframe. Resolve units
			// against the Cover itself, independently of its content's height.
			const pixelsPerUnit = getPixelsPerUnit(
				ref.current,
				minHeightUnit
			);
			// Keep the existing pixel fallback for custom units that cannot be
			// resolved here, or when their reference dimension is zero.
			resizeUnitRef.current =
				Number.isFinite( pixelsPerUnit ) &&
				( pixelsPerUnit as number ) > 0
					? {
							unit: minHeightUnit,
							pixelsPerUnit: pixelsPerUnit as number,
						}
					: { unit: 'px', pixelsPerUnit: 1 };
			toggleSelection( false );
		},
		onResize: setMinHeight,
		onResizeStop: ( newMinHeight?: number ) => {
			toggleSelection( true );
			setMinHeight( newMinHeight );
		},
		// Hide the resize handle if an aspect ratio is set, as the aspect ratio takes precedence.
		showHandle: ! hasAspectRatio,
		size: resizableBoxDimensions,
		width,
	};

	if ( ! useFeaturedImage && ! hasInnerBlocks && ! hasBackground ) {
		return (
			<>
				{ blockControls }
				{ inspectorControls }
				{ embedVideoUrlInput }
				{ hasNonContentControls && isSelected && isMinHeightEnabled && (
					<ResizableCoverPopover { ...resizableCoverProps } />
				) }
				<TagName
					{ ...blockProps }
					className={ clsx( 'is-placeholder', blockProps.className ) }
				>
					{ resizeListener }
					<CoverPlaceholder
						onSelectMedia={ onSelectMedia }
						onSelectURL={ onSelectURL }
						onError={ onUploadError }
						toggleUseFeaturedImage={ toggleUseFeaturedImage }
					>
						<div className="wp-block-cover__placeholder-background-options">
							<ColorPalette
								disableCustomColors
								value={ overlayColor.color }
								onChange={ onSetOverlayColor }
								clearable={ false }
								presentation="toggle-buttons"
								aria-label={ __( 'Overlay color' ) }
							/>
						</div>
					</CoverPlaceholder>
				</TagName>
			</>
		);
	}

	const classes = clsx(
		{
			'is-dark-theme': isDark,
			'is-light': ! isDark,
			'is-transient': isUploadingMedia || isSwappingMedia,
			'has-parallax': hasParallax,
			'is-repeated': isRepeated,
			'has-custom-content-position':
				! isContentPositionCenter( contentPosition ),
		},
		getPositionClassName( contentPosition )
	);

	const showOverlay =
		url || ! useFeaturedImage || ( useFeaturedImage && ! url );

	return (
		<>
			{ blockControls }
			{ inspectorControls }
			{ embedVideoUrlInput }
			<TagName
				{ ...blockProps }
				className={ clsx( classes, blockProps.className ) }
				data-url={ url }
			>
				{ resizeListener }

				{ ! url && useFeaturedImage && (
					<Placeholder
						className="wp-block-cover__image--placeholder-image"
						withIllustration
					/>
				) }

				{ url &&
					isImageBackground &&
					( isImgElement ? (
						<img
							ref={
								mediaElement as RefObject< HTMLImageElement >
							}
							className="wp-block-cover__image-background"
							alt={ alt }
							src={ url }
							style={ mediaStyle }
							onLoad={ () => setIsSwappingMedia( false ) }
							onError={ () => setIsSwappingMedia( false ) }
						/>
					) : (
						<div
							ref={ mediaElement as RefObject< HTMLDivElement > }
							role={ alt ? 'img' : undefined }
							aria-label={ alt ? alt : undefined }
							className={ clsx(
								classes,
								'wp-block-cover__image-background'
							) }
							style={ { backgroundImage, backgroundPosition } }
						/>
					) ) }
				{ url && isVideoBackground && (
					<video
						key={ url }
						ref={ mediaElement as RefObject< HTMLVideoElement > }
						className="wp-block-cover__video-background"
						autoPlay={ ! prefersReducedMotion }
						muted
						loop
						src={ url }
						onLoadedData={ ( event ) =>
							onVideoLoadedData( event.currentTarget )
						}
						poster={ poster }
						style={ mediaStyle }
					/>
				) }
				{ isEmbedVideoBackground && embedHtml && (
					<div
						ref={ mediaElement as RefObject< HTMLDivElement > }
						className="wp-block-cover__video-background wp-block-cover__embed-background"
						style={ mediaStyle }
					>
						<SandBox
							allowSameOrigin
							html={ embedHtml }
							title="Background video"
							styles={ [
								'iframe{position:fixed;top:0;left:0;width:100%;height:100%;}',
							] }
						/>
					</div>
				) }
				{ isEmbedVideoBackground && ! embedHtml && isFetchingEmbed && (
					<WCSpinner />
				) }

				{ showOverlay && (
					<span
						aria-hidden="true"
						className={ clsx(
							'wp-block-cover__background',
							dimRatioToClass( dimRatio ),
							{
								[ overlayColor.class as string ]:
									overlayColor.class,
								'has-background-dim': dimRatio !== undefined,
								// For backwards compatibility. Former versions of the Cover Block applied
								// `.wp-block-cover__gradient-background` in the presence of
								// media, a gradient and a dim.
								'wp-block-cover__gradient-background':
									url && gradientValue && dimRatio !== 0,
								'has-background-gradient': gradientValue,
								[ gradientClass as string ]: gradientClass,
							}
						) }
						style={ { backgroundImage: gradientValue, ...bgStyle } }
					/>
				) }

				{ ( isUploadingMedia || isSwappingMedia ) && <WCSpinner /> }

				<CoverPlaceholder
					disableMediaButtons
					onSelectMedia={ onSelectMedia }
					onError={ onUploadError }
					toggleUseFeaturedImage={ toggleUseFeaturedImage }
				/>
				<div { ...innerBlocksProps } />
			</TagName>
			{ hasNonContentControls && isSelected && isMinHeightEnabled && (
				<ResizableCoverPopover { ...resizableCoverProps } />
			) }
		</>
	);
}

export default compose( [
	withColors( { overlayColor: 'background-color' } ),
] )( CoverEdit ) as ComponentType< BlockEditProps< CoverAttributes > >;
