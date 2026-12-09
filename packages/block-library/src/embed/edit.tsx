import clsx from 'clsx';
import { __, _x, sprintf } from '@wordpress/i18n';
import { useState, useEffect } from '@wordpress/element';
import { useDispatch, useSelect } from '@wordpress/data';
import { useViewportMatch } from '@wordpress/compose';
import {
	useBlockProps,
	useBlockEditingMode,
	store as blockEditorStore,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { store as coreStore } from '@wordpress/core-data';
import { Caption } from '../utils/caption';
import { unlock } from '../lock-unlock';
import { useMaxWidthObserver } from '../image/use-max-width-observer';
import {
	createUpgradedEmbedBlock,
	findMoreSuitableBlock,
	getClassNames,
	rewriteXToTwitter,
	removeAspectRatioClasses,
	fallback,
	getEmbedInfoByProvider,
	getMergedAttributesWithPreview,
} from './util';
import EmbedControls from './embed-controls';
import { embedContentIcon } from './icons';
import EmbedLoading from './embed-loading';
import EmbedPlaceholder from './embed-placeholder';
import EmbedPreview from './embed-preview';
import ResizableEmbed from './resizable-embed';
import type { EmbedEditProps, EmbedPreviewData } from './types';

const { cleanEmptyObject } = unlock( blockEditorPrivateApis );

/**
 * The narrowest and widest a floated embed can be, matching the `min-width`
 * (`$break-zoomed-in`) and `max-width` in style.scss.
 */
const MIN_FLOATED_WIDTH = 280;
const MAX_FLOATED_WIDTH = 360;

/**
 * Whether a block is centered in its container: aligned center, or in a
 * constrained layout, which centers blocks that aren't floated or full width.
 *
 * @param element The block's element.
 * @param align   The block's alignment.
 * @return Whether the block is centered.
 */
function isBlockCentered( element: HTMLElement | null, align?: string ) {
	if ( align === 'center' ) {
		return true;
	}
	if ( align === 'left' || align === 'right' ) {
		return false;
	}
	const parentClasses = element?.parentElement?.classList;
	return (
		!! parentClasses?.contains( 'is-layout-constrained' ) &&
		! parentClasses.contains( 'is-content-justification-left' ) &&
		! parentClasses.contains( 'is-content-justification-right' )
	);
}

const EmbedEdit = ( props: EmbedEditProps ) => {
	const {
		attributes: {
			providerNameSlug,
			previewable,
			responsive,
			url: attributesUrl,
			align,
			style,
		},
		attributes,
		isSelected,
		onReplace,
		setAttributes,
		insertBlocksAfter,
		__unstableParentLayout: parentLayout,
	} = props;

	const defaultEmbedInfo = {
		title: _x( 'Embed', 'block title' ),
		icon: embedContentIcon,
	};
	const { icon, title } =
		getEmbedInfoByProvider( providerNameSlug ) || defaultEmbedInfo;

	const [ url, setURL ] = useState( attributesUrl );
	const [ isEditingURL, setIsEditingURL ] = useState( false );
	const { invalidateResolution } = useDispatch( coreStore );
	const { __unstableMarkNextChangeAsNotPersistent } =
		useDispatch( blockEditorStore );
	const [ maxWidthObserver, maxContentWidth ] = useMaxWidthObserver();
	const [ blockElement, setBlockElement ] = useState< HTMLElement | null >(
		null
	);
	// Like the image block, don't resize in flex and grid layouts, where the
	// layout sizes the embed through its child layout controls instead.
	const parentLayoutType = parentLayout?.type || parentLayout?.default?.type;
	const isInSizedLayout =
		parentLayoutType === 'flex' || parentLayoutType === 'grid';
	// Also like the image block, don't resize on small screens, where dragging
	// competes with scrolling, or when only the block's content can be edited.
	const isLargeViewport = useViewportMatch( 'medium' );
	const blockEditingMode = useBlockEditingMode();
	// The width while the embed is being resized, before it's saved.
	const [ resizingWidth, setResizingWidth ] = useState< number | null >(
		null
	);

	const {
		preview,
		fetching,
		themeSupportsResponsive,
		cannotEmbed,
		hasResolved,
	} = useSelect(
		( select ) => {
			const {
				getEmbedPreview,
				isPreviewEmbedFallback,
				getThemeSupports,
				hasFinishedResolution,
			} = select( coreStore );
			if ( ! attributesUrl ) {
				return { fetching: false, cannotEmbed: false };
			}

			// Embed previews arrive untyped from the oEmbed proxy endpoint.
			const embedPreview = getEmbedPreview( attributesUrl ) as
				EmbedPreviewData | undefined;
			const previewIsFallback = isPreviewEmbedFallback( attributesUrl );

			// No html to show: the provider or URL can't be embedded, or core
			// dropped the html, as it does on the front end.
			const validPreview = !! embedPreview?.html;
			const resolved = hasFinishedResolution( 'getEmbedPreview', [
				attributesUrl,
			] );
			return {
				preview: validPreview ? embedPreview : undefined,
				// Also loading before the request starts, which is a tick
				// after the URL is set.
				fetching: ! resolved,
				// Theme supports arrive untyped from the REST API.
				themeSupportsResponsive: getThemeSupports()[
					'responsive-embeds'
				] as boolean | undefined,
				cannotEmbed: ! validPreview || previewIsFallback,
				hasResolved: resolved,
			};
		},
		[ attributesUrl ]
	);

	/**
	 * Returns the attributes derived from the preview, merged with the current attributes.
	 *
	 * @return Merged attributes.
	 */
	const getMergedAttributes = () =>
		getMergedAttributesWithPreview(
			attributes,
			preview,
			title,
			responsive
		);

	function toggleResponsive( newAllowResponsive: boolean ) {
		const { className } = attributes;
		// The controls calling this only render with a preview.
		const { html } = preview!;
		setAttributes( {
			allowResponsive: newAllowResponsive,
			className: getClassNames(
				html,
				className,
				responsive && newAllowResponsive
			),
		} );
	}

	// When the preview can't be embedded, retry without any trailing slash.
	useEffect( () => {
		if ( ! cannotEmbed || ! hasResolved || ! attributesUrl ) {
			return;
		}

		const newURL = attributesUrl.replace( /\/$/, '' );
		if ( newURL === attributesUrl ) {
			return;
		}

		setURL( newURL );
		setIsEditingURL( false );
		__unstableMarkNextChangeAsNotPersistent();
		setAttributes( { url: newURL } );
	}, [
		attributesUrl,
		cannotEmbed,
		hasResolved,
		setAttributes,
		__unstableMarkNextChangeAsNotPersistent,
	] );

	// Apply preview-derived attributes once the preview resolves.
	useEffect( () => {
		if ( ! preview || isEditingURL ) {
			return;
		}

		const mergedAttributes = getMergedAttributes();

		if ( onReplace ) {
			const upgradedBlock = createUpgradedEmbedBlock(
				props,
				mergedAttributes
			);

			if ( upgradedBlock ) {
				// Mutate via setAttributes; onReplace would remount the
				// block and clear the URL textbox on undo.
				__unstableMarkNextChangeAsNotPersistent();
				setAttributes( upgradedBlock.attributes );
				return;
			}
		}

		const hasChanges = Object.keys( mergedAttributes ).some(
			( key ) => mergedAttributes[ key ] !== attributes[ key ]
		);

		if ( hasChanges ) {
			// Merge into the URL-submit undo level so a single undo
			// reverts both the submit and the preview-driven attributes.
			__unstableMarkNextChangeAsNotPersistent();
			setAttributes( mergedAttributes );
		}
	}, [ preview, isEditingURL ] );

	const blockProps = useBlockProps( { ref: setBlockElement } );

	if ( fetching ) {
		return (
			<div { ...blockProps }>
				<EmbedLoading />
			</div>
		);
	}

	// translators: %s: type of embed e.g: "YouTube", "Twitter", etc. "Embed" is used when no specific type exists
	const label = sprintf( __( '%s URL' ), title );

	// No preview, or we can't embed the current URL, or we've clicked the edit button.
	const showEmbedPlaceholder = ! preview || cannotEmbed || isEditingURL;

	if ( showEmbedPlaceholder ) {
		return (
			<div { ...blockProps }>
				<EmbedPlaceholder
					icon={ icon }
					label={ label }
					onSubmit={ ( event ) => {
						if ( event ) {
							event.preventDefault();
						}

						const rewrittenURL = rewriteXToTwitter( url );
						const blockClass = removeAspectRatioClasses(
							attributes.className
						);

						setURL( rewrittenURL );
						setAttributes( {
							url: rewrittenURL,
							...findMoreSuitableBlock( rewrittenURL )
								?.attributes,
							className: blockClass,
						} );
						setIsEditingURL( false );
					} }
					value={ url }
					cannotEmbed={ cannotEmbed }
					onChange={ ( value ) => setURL( value ) }
					fallback={
						onReplace ? () => fallback( url, onReplace ) : undefined
					}
					tryAgain={ () => {
						invalidateResolution( 'getEmbedPreview', [ url ] );
					} }
				/>
			</div>
		);
	}

	// Even though we set attributes that get derived from the preview,
	// we don't access them directly because for the initial render,
	// the `setAttributes` call will not have taken effect. If we're
	// rendering responsive content, setting the responsive classes
	// after the preview has been rendered can result in unwanted
	// clipping or scrollbars. The `getAttributesFromPreview` function
	// that `getMergedAttributes` uses is memoized so that we're not
	// calculating them on every render.
	const {
		type,
		allowResponsive,
		className: classFromPreview,
	} = getMergedAttributes();
	const className = clsx( classFromPreview, props.className );

	// Only embeds that keep their aspect ratio can be resized, since their
	// height follows their width. Wide and full width embeds fill their space.
	const canResize =
		!! previewable &&
		type !== 'wp-embed' &&
		className.split( ' ' ).includes( 'wp-has-aspect-ratio' ) &&
		align !== 'wide' &&
		align !== 'full' &&
		! isInSizedLayout &&
		isLargeViewport &&
		blockEditingMode === 'default';
	const isFloated = align === 'left' || align === 'right';

	const onResizeStop = ( newWidth: number ) => {
		setResizingWidth( null );
		// Clear the width when resized to fill the container.
		const isFullWidth =
			! isFloated &&
			!! maxContentWidth &&
			Math.abs( newWidth - maxContentWidth ) < 10;
		setAttributes( {
			style: cleanEmptyObject( {
				...style,
				dimensions: {
					...style?.dimensions,
					width: isFullWidth ? undefined : `${ newWidth }px`,
				},
			} ),
		} );
	};

	return (
		<>
			<EmbedControls
				showEditButton={ preview && ! cannotEmbed }
				themeSupportsResponsive={ themeSupportsResponsive }
				blockSupportsResponsive={ responsive }
				allowResponsive={ allowResponsive }
				toggleResponsive={ toggleResponsive }
				switchBackToURLInput={ () => setIsEditingURL( true ) }
			/>
			<figure
				{ ...blockProps }
				className={ clsx( blockProps.className, className, {
					[ `is-type-${ type }` ]: type,
					[ `is-provider-${ providerNameSlug }` ]: providerNameSlug,
					[ `wp-block-embed-${ providerNameSlug }` ]:
						providerNameSlug,
				} ) }
				style={
					resizingWidth
						? { ...blockProps.style, width: `${ resizingWidth }px` }
						: blockProps.style
				}
			>
				<ResizableEmbed
					isEnabled={ canResize }
					showHandles={ isSelected }
					isCentered={ isBlockCentered( blockElement, align ) }
					align={ align }
					minWidth={ isFloated ? MIN_FLOATED_WIDTH : undefined }
					maxWidth={
						isFloated
							? MAX_FLOATED_WIDTH
							: ( maxContentWidth ?? undefined )
					}
					onResize={ setResizingWidth }
					onResizeStop={ onResizeStop }
				>
					<EmbedPreview
						preview={ preview }
						previewable={ previewable }
						className={ className }
						url={ url }
						type={ type }
						isSelected={ isSelected }
						icon={ icon }
						label={ label }
					/>
				</ResizableEmbed>
				<Caption
					attributes={ attributes }
					setAttributes={ setAttributes }
					isSelected={ isSelected }
					insertBlocksAfter={ insertBlocksAfter }
					label={ __( 'Embed caption text' ) }
					showToolbarButton={ isSelected }
				/>
			</figure>
			{
				// Measures the widest the embed can be resized to. It can't be
				// the first element, as that breaks the in-between inserter.
				isSelected && canResize && ! isFloated && maxWidthObserver
			}
		</>
	);
};

export default EmbedEdit;
