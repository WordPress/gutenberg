import clsx from 'clsx';
import { __, sprintf } from '@wordpress/i18n';
import { applyFilters } from '@wordpress/hooks';
import {
	DropZone,
	Button,
	Spinner as WCSpinner,
	withNotices,
	withFilters,
	__experimentalHStack as HStack,
	Notice as WCNotice,
} from '@wordpress/components';
import { isBlobURL } from '@wordpress/blob';
import { useState, useRef } from '@wordpress/element';
import { compose } from '@wordpress/compose';
import { useSelect, withDispatch, withSelect } from '@wordpress/data';
import {
	MediaUpload,
	MediaUploadCheck,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { store as coreStore } from '@wordpress/core-data';
import type { ComponentType, ReactNode } from 'react';
import PostFeaturedImageCheck from './check';
import { store as editorStore } from '../../store';
import type { MediaUploadArgs } from '../../utils/types';

interface PostTypeInfo {
	labels?: {
		featured_image?: string;
		set_featured_image?: string;
	};
}

interface MediaSize {
	width: number;
	height: number;
	source_url: string;
	file?: string;
}

interface MediaRecord {
	id: number;
	alt_text?: string;
	slug?: string;
	source_url?: string;
	media_details?: {
		width?: number;
		height?: number;
		sizes?: Record< string, MediaSize >;
	};
}

interface NoticeOperations {
	removeAllNotices: () => void;
	createErrorNotice: ( message: string ) => void;
}

interface PostFeaturedImageProps {
	currentPostId?: number;
	featuredImageId?: number;
	onUpdateImage: ( image: { id: number } ) => void;
	onRemoveImage: () => void;
	media?: MediaRecord | null;
	postType?: PostTypeInfo;
	noticeUI?: ReactNode;
	noticeOperations: NoticeOperations;
	isRequestingFeaturedImageMedia?: boolean;
}

const ALLOWED_MEDIA_TYPES = [ 'image' ];

// Used when labels from post type were not yet loaded or when they are not present.
const DEFAULT_FEATURE_IMAGE_LABEL = __( 'Featured image' );
const DEFAULT_SET_FEATURE_IMAGE_LABEL = __( 'Add a featured image' );

const instructions = (
	<p>
		{ __(
			'To edit the featured image, you need permission to upload media.'
		) }
	</p>
);

function getMediaDetails(
	media: MediaRecord | null | undefined,
	postId: number | undefined
) {
	if ( ! media ) {
		return {};
	}

	const defaultSize = applyFilters(
		'editor.PostFeaturedImage.imageSize',
		'large',
		media.id,
		postId
	) as string;
	if ( defaultSize in ( media?.media_details?.sizes ?? {} ) ) {
		const size = media.media_details!.sizes![ defaultSize ];
		return {
			mediaWidth: size.width,
			mediaHeight: size.height,
			mediaSourceUrl: size.source_url,
		};
	}

	// Use fallbackSize when defaultSize is not available.
	const fallbackSize = applyFilters(
		'editor.PostFeaturedImage.imageSize',
		'thumbnail',
		media.id,
		postId
	) as string;
	if ( fallbackSize in ( media?.media_details?.sizes ?? {} ) ) {
		const size = media.media_details!.sizes![ fallbackSize ];
		return {
			mediaWidth: size.width,
			mediaHeight: size.height,
			mediaSourceUrl: size.source_url,
		};
	}

	// Use full image size when fallbackSize and defaultSize are not available.
	return {
		mediaWidth: media.media_details?.width,
		mediaHeight: media.media_details?.height,
		mediaSourceUrl: media.source_url,
	};
}

function PostFeaturedImage( {
	currentPostId,
	featuredImageId,
	onUpdateImage,
	onRemoveImage,
	media,
	postType,
	noticeUI,
	noticeOperations,
	isRequestingFeaturedImageMedia,
}: PostFeaturedImageProps ) {
	const returnsFocusRef = useRef( false );
	const [ isLoading, setIsLoading ] = useState( false );
	const { getSettings } = useSelect( blockEditorStore );
	const { mediaSourceUrl } = getMediaDetails( media, currentPostId );

	function onDropFiles( filesList: File[] ) {
		const mediaUpload = getSettings().mediaUpload as
			( ( args: MediaUploadArgs ) => void ) | undefined;
		mediaUpload?.( {
			allowedTypes: ALLOWED_MEDIA_TYPES,
			filesList,
			onFileChange( [ image ] ) {
				if ( isBlobURL( image?.url ) ) {
					setIsLoading( true );
					return;
				}
				if ( image && image.id ) {
					onUpdateImage( { id: image.id } );
				}
				setIsLoading( false );
			},
			onError( message ) {
				noticeOperations.removeAllNotices();
				noticeOperations.createErrorNotice( message );
			},
			multiple: false,
		} );
	}

	/**
	 * Generates the featured image alt text for this editing context.
	 *
	 * @param imageMedia The image media object.
	 * @return The featured image alt text.
	 */
	function getImageDescription( imageMedia: MediaRecord ) {
		if ( imageMedia.alt_text ) {
			return sprintf(
				// Translators: %s: The selected image alt text.
				__( 'Current image: %s' ),
				imageMedia.alt_text
			);
		}
		return sprintf(
			// Translators: %s: The selected image filename.
			__(
				'The current image has no alternative text. The file name is: %s'
			),
			imageMedia.media_details?.sizes?.full?.file || imageMedia.slug || ''
		);
	}

	function returnFocus( node: HTMLButtonElement | null ) {
		if ( returnsFocusRef.current && node ) {
			node.focus();
			returnsFocusRef.current = false;
		}
	}

	const isMissingMedia =
		! isRequestingFeaturedImageMedia && !! featuredImageId && ! media;

	return (
		<PostFeaturedImageCheck>
			{ noticeUI }
			<div className="editor-post-featured-image">
				{ media && (
					<div
						id={ `editor-post-featured-image-${ featuredImageId }-describedby` }
						className="hidden"
					>
						{ getImageDescription( media ) }
					</div>
				) }
				<MediaUploadCheck fallback={ instructions }>
					<MediaUpload
						title={
							postType?.labels?.featured_image ||
							DEFAULT_FEATURE_IMAGE_LABEL
						}
						onSelect={ onUpdateImage }
						featuredImageFlow
						// The deprecated name is passed too, because
						// `editor.MediaUpload` callbacks read it to recognize
						// the featured image. It will be removed in the near
						// future, and passing both raises no warning.
						unstableFeaturedImageFlow
						allowedTypes={ ALLOWED_MEDIA_TYPES }
						modalClass="editor-post-featured-image__media-modal"
						render={ ( { open } ) => (
							<div className="editor-post-featured-image__container">
								{ isMissingMedia ? (
									<WCNotice
										status="warning"
										isDismissible={ false }
									>
										{ __(
											'Could not retrieve the featured image data.'
										) }
									</WCNotice>
								) : (
									<Button
										__next40pxDefaultSize
										ref={ returnFocus }
										className={
											! featuredImageId
												? 'editor-post-featured-image__toggle'
												: 'editor-post-featured-image__preview'
										}
										onClick={ open }
										aria-label={
											! featuredImageId
												? undefined
												: __(
														'Edit or replace the featured image'
													)
										}
										aria-describedby={
											! featuredImageId
												? undefined
												: `editor-post-featured-image-${ featuredImageId }-describedby`
										}
										aria-haspopup="dialog"
										disabled={ isLoading }
										accessibleWhenDisabled
									>
										{ !! featuredImageId && media && (
											<img
												className="editor-post-featured-image__preview-image"
												src={ mediaSourceUrl }
												alt={ getImageDescription(
													media
												) }
											/>
										) }
										{ ( isLoading ||
											isRequestingFeaturedImageMedia ) && (
											<WCSpinner />
										) }
										{ ! featuredImageId &&
											! isLoading &&
											( postType?.labels
												?.set_featured_image ||
												DEFAULT_SET_FEATURE_IMAGE_LABEL ) }
									</Button>
								) }
								{ !! featuredImageId && (
									<HStack
										className={ clsx(
											'editor-post-featured-image__actions',
											{
												'editor-post-featured-image__actions-missing-image':
													isMissingMedia,
												'editor-post-featured-image__actions-is-requesting-image':
													isRequestingFeaturedImageMedia,
											}
										) }
									>
										<Button
											__next40pxDefaultSize
											className="editor-post-featured-image__action"
											onClick={ open }
											aria-haspopup="dialog"
											variant={
												isMissingMedia
													? 'secondary'
													: undefined
											}
										>
											{ __( 'Replace' ) }
										</Button>
										<Button
											__next40pxDefaultSize
											className="editor-post-featured-image__action"
											onClick={ () => {
												onRemoveImage();
												// Signal that the toggle button should be focused,
												// when it is rendered. Can't focus it directly here
												// because it's rendered conditionally.
												returnsFocusRef.current = true;
											} }
											variant={
												isMissingMedia
													? 'secondary'
													: undefined
											}
											isDestructive={ isMissingMedia }
										>
											{ __( 'Remove' ) }
										</Button>
									</HStack>
								) }
								<DropZone onFilesDrop={ onDropFiles } />
							</div>
						) }
						value={ featuredImageId }
					/>
				</MediaUploadCheck>
			</div>
		</PostFeaturedImageCheck>
	);
}

const applyWithSelect = withSelect( ( select ) => {
	const { getEntityRecord, getPostType, hasFinishedResolution } =
		select( coreStore );
	const { getCurrentPostId, getEditedPostAttribute } = select( editorStore );
	const featuredImageId = getEditedPostAttribute( 'featured_media' ) as
		number | undefined;

	return {
		media: featuredImageId
			? ( getEntityRecord( 'postType', 'attachment', featuredImageId, {
					context: 'view',
				} ) as MediaRecord | undefined )
			: null,
		currentPostId: getCurrentPostId(),
		postType: getPostType( getEditedPostAttribute( 'type' ) as string ) as
			PostTypeInfo | undefined,
		featuredImageId,
		isRequestingFeaturedImageMedia:
			!! featuredImageId &&
			! hasFinishedResolution( 'getEntityRecord', [
				'postType',
				'attachment',
				featuredImageId,
				{ context: 'view' },
			] ),
	};
} );

const applyWithDispatch = withDispatch( ( dispatch, ownProps, { select } ) => {
	const noticeOperations = ownProps.noticeOperations as NoticeOperations;
	const { editPost } = dispatch( editorStore );
	return {
		onUpdateImage( image: { id: number } ) {
			editPost( { featured_media: image.id } );
		},
		onDropImage( filesList: File[] ) {
			const mediaUpload = select( blockEditorStore ).getSettings()
				.mediaUpload as
				( ( args: MediaUploadArgs ) => void ) | undefined;
			mediaUpload?.( {
				allowedTypes: [ 'image' ],
				filesList,
				onFileChange( [ image ] ) {
					if ( image?.id ) {
						editPost( { featured_media: image.id } );
					}
				},
				onError( message: string ) {
					noticeOperations.removeAllNotices();
					noticeOperations.createErrorNotice( message );
				},
				multiple: false,
			} );
		},
		onRemoveImage() {
			editPost( { featured_media: 0 } );
		},
	};
} );

/**
 * Renders the component for managing the featured image of a post.
 */
export default compose(
	withNotices,
	applyWithSelect,
	applyWithDispatch,
	withFilters( 'editor.PostFeaturedImage' )
)( PostFeaturedImage ) as ComponentType< {} >;
