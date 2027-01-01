import {
	Button as WCButton,
	Icon as WCIcon,
	Modal,
} from '@wordpress/components';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { flushSync, useCallback, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { media, postContent, postFeaturedImage } from '@wordpress/icons';
import { findTransform, getBlockTransforms } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as coreStore } from '@wordpress/core-data';
import {
	validateFileSize,
	validateMimeTypeForUser,
} from '@wordpress/media-utils';
import { store as noticesStore } from '@wordpress/notices';
import type { ComponentProps } from 'react';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import type { EditorMediaSettings, MediaUploadArgs } from '../../utils/types';
import PostFeaturedImageCheck from '../post-featured-image/check';

type MediaUpload = ( args: MediaUploadArgs ) => void;

interface FilesTransform {
	type: string;
	blockName: string;
	isMatch?: ( files: File[] ) => boolean;
	transform: (
		files: File[],
		onChange: ( id: string, attributes: Record< string, unknown > ) => void
	) => Block | Block[];
}

function getModalTitle( files: File[] ) {
	const isSingle = files.length === 1;
	const isEvery = ( type: string ) =>
		files.every( ( file ) => file.type.startsWith( type ) );

	if ( isEvery( 'image/' ) ) {
		return isSingle
			? __( 'Where do you want to insert the image?' )
			: __( 'Where do you want to insert the images?' );
	}
	if ( isEvery( 'video/' ) ) {
		return isSingle
			? __( 'Where do you want to insert the video?' )
			: __( 'Where do you want to insert the videos?' );
	}
	if ( isEvery( 'audio/' ) ) {
		return isSingle
			? __( 'Where do you want to insert the audio file?' )
			: __( 'Where do you want to insert the audio files?' );
	}
	return isSingle
		? __( 'Where do you want to insert the file?' )
		: __( 'Where do you want to insert the files?' );
}

function getEndOfContentLabel( postType: string | null ) {
	switch ( postType ) {
		case 'post':
			return __( 'End of the post' );
		case 'page':
			return __( 'End of the page' );
		default:
			return __( 'End of the content' );
	}
}

function Option( {
	icon,
	label,
	onClick,
}: {
	icon: ComponentProps< typeof WCIcon >[ 'icon' ];
	label: string;
	onClick: () => void;
} ) {
	return (
		<WCButton
			__next40pxDefaultSize
			className="editor-dropped-files-modal__option"
			onClick={ onClick }
		>
			<span className="editor-dropped-files-modal__option-icon">
				<WCIcon icon={ icon } size={ 48 } />
			</span>
			<span className="editor-dropped-files-modal__option-label">
				{ label }
			</span>
		</WCButton>
	);
}

/**
 * Checks dropped files before asking where to insert them. Shows an error notice
 * for the ones that can't be uploaded.
 *
 * @return The files to insert, and functions to set and clear them.
 */
export function useDroppedFiles() {
	const [ files, setFiles ] = useState< File[] >( [] );
	const registry = useRegistry();

	const onFilesDrop = useCallback(
		( droppedFiles: File[] ) => {
			const { createErrorNotice, removeNotice } =
				registry.dispatch( noticesStore );
			const noticeOptions = {
				id: 'dropped-files-error',
				type: 'snackbar',
				explicitDismiss: true,
			} as const;
			removeNotice( noticeOptions.id );

			if (
				! registry.select( blockEditorStore ).getSettings().mediaUpload
			) {
				createErrorNotice(
					__(
						"Your account doesn't have permission to upload files."
					),
					noticeOptions
				);
				return;
			}

			const { allowedMimeTypes, maxUploadFileSize } = registry
				.select( editorStore )
				.getEditorSettings() as EditorMediaSettings;
			const errors: string[] = [];
			const validFiles = droppedFiles.filter( ( file ) => {
				try {
					validateMimeTypeForUser( file, allowedMimeTypes );
					validateFileSize( file, maxUploadFileSize );
					return true;
				} catch ( error ) {
					errors.push( ( error as Error ).message );
					return false;
				}
			} );

			if ( errors.length ) {
				createErrorNotice(
					errors.length === 1
						? errors[ 0 ]
						: sprintf(
								/* translators: %d: Number of files. */
								_n(
									"%d file can't be uploaded. Check the file type and size.",
									"%d files can't be uploaded. Check the file types and sizes.",
									errors.length
								),
								errors.length
							),
					noticeOptions
				);
			}
			setFiles( validFiles );
		},
		[ registry ]
	);
	const clearFiles = useCallback( () => setFiles( [] ), [] );

	return { files, onFilesDrop, clearFiles };
}

/**
 * Asks where to insert files that were dropped outside of a drop zone.
 *
 * @param props                 Props.
 * @param props.files           The files.
 * @param props.canInsertBlocks Whether the editor shows the blocks.
 * @param props.onClose         Called when the files are inserted or dismissed.
 */
export default function DroppedFilesModal( {
	files,
	canInsertBlocks,
	onClose,
}: {
	files: File[];
	canInsertBlocks: boolean;
	onClose: () => void;
} ) {
	const { postType, postId, featuredImageLabel, rootClientId, mediaUpload } =
		useSelect( ( select ) => {
			const { getSettings, getSectionRootClientId } = unlock(
				select( blockEditorStore )
			);
			const { getCurrentPostType, getRenderingMode } =
				select( editorStore );
			const _postType = getCurrentPostType();
			// The content of the post within its template, or the main area of a
			// template. Otherwise, the editor only shows the content.
			const hasSectionRoot =
				getRenderingMode() === 'template-locked' ||
				_postType === 'wp_template';
			return {
				postType: _postType,
				featuredImageLabel: _postType
					? select( coreStore ).getPostType( _postType )?.labels
							?.featured_image
					: undefined,
				postId: select( editorStore ).getCurrentPostId(),
				rootClientId:
					( hasSectionRoot && getSectionRootClientId() ) || undefined,
				mediaUpload: getSettings().mediaUpload as
					MediaUpload | undefined,
			};
		}, [] );
	const { canInsertBlockType } = useSelect( blockEditorStore );
	const transform =
		canInsertBlocks &&
		( findTransform( getBlockTransforms( 'from' ), ( candidate ) => {
			const { type, blockName, isMatch } =
				candidate as unknown as FilesTransform;
			return (
				type === 'files' &&
				canInsertBlockType( blockName, rootClientId ) &&
				( ! isMatch || isMatch( files ) )
			);
		} ) as unknown as FilesTransform | null );
	const { insertBlocks, updateBlockAttributes } =
		useDispatch( blockEditorStore );
	const { editEntityRecord } = useDispatch( coreStore );
	const { createErrorNotice } = useDispatch( noticesStore );

	function onError( message: string ) {
		createErrorNotice( message, {
			type: 'snackbar',
			explicitDismiss: true,
		} );
	}

	function addToMediaLibrary() {
		mediaUpload?.( { filesList: files, onFileChange() {}, onError } );
		onClose();
	}

	function insertAtEnd() {
		// The modal returns focus when it closes. Close it first, to leave focus
		// on the inserted block.
		flushSync( onClose );
		const blocks = ( transform as FilesTransform ).transform(
			files,
			updateBlockAttributes
		);
		insertBlocks(
			Array.isArray( blocks ) ? blocks : [ blocks ],
			undefined,
			rootClientId
		);
	}

	function setAsFeaturedImage() {
		mediaUpload?.( {
			allowedTypes: [ 'image' ],
			filesList: files,
			multiple: false,
			onFileChange( [ image ] ) {
				// There's no ID until the image is uploaded. By then, the editor
				// can show another post.
				if ( image?.id ) {
					editEntityRecord( 'postType', postType!, postId!, {
						featured_media: image.id,
					} );
				}
			},
			onError,
		} );
		onClose();
	}

	return (
		<Modal
			className="editor-dropped-files-modal"
			title={ getModalTitle( files ) }
			onRequestClose={ onClose }
			focusOnMount="firstContentElement"
		>
			<div className="editor-dropped-files-modal__options">
				<Option
					icon={ media }
					label={ __( 'Media Library' ) }
					onClick={ addToMediaLibrary }
				/>
				{ transform && (
					<Option
						icon={ postContent }
						label={ getEndOfContentLabel( postType ) }
						onClick={ insertAtEnd }
					/>
				) }
				{ files.length === 1 &&
					files[ 0 ].type.startsWith( 'image/' ) && (
						<PostFeaturedImageCheck>
							<Option
								icon={ postFeaturedImage }
								label={
									featuredImageLabel || __( 'Featured image' )
								}
								onClick={ setAsFeaturedImage }
							/>
						</PostFeaturedImageCheck>
					) }
			</div>
		</Modal>
	);
}
