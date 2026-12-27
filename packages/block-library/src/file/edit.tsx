import clsx from 'clsx';
import { isBlobURL } from '@wordpress/blob';
import {
	__unstableGetAnimateClassName as getAnimateClassName,
	ResizableBox,
	ToolbarButton,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { useSelect, useDispatch } from '@wordpress/data';
import {
	BlockControls,
	BlockIcon,
	InspectorControls,
	MediaPlaceholder,
	MediaReplaceFlow,
	RichText,
	useBlockProps,
	store as blockEditorStore,
	__experimentalGetElementClassName,
} from '@wordpress/block-editor';
import { useCopyToClipboard } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { file as icon } from '@wordpress/icons';
import { store as coreStore } from '@wordpress/core-data';
import { store as noticesStore } from '@wordpress/notices';
import { getFilename } from '@wordpress/url';
import type { BlockEditProps } from '@wordpress/blocks';
import FileBlockInspector from './inspector';
import { browserSupportsPdfs } from './utils';
import removeAnchorTag from '../utils/remove-anchor-tag';
import {
	useTemporaryURL,
	useUploadMediaFromBlobURL,
	useResumeUploadFromMarker,
	useUploadId,
	useToolsPanelDropdownMenuProps,
} from '../utils/hooks';
import type {
	ClipboardToolbarButtonProps,
	FileAttributes,
	MediaFile,
} from './types';
import { MediaControl } from '../utils/media-control';

export const MIN_PREVIEW_HEIGHT = 200;
export const MAX_PREVIEW_HEIGHT = 2000;

function ClipboardToolbarButton( {
	text,
	disabled,
}: ClipboardToolbarButtonProps ) {
	const { createNotice } = useDispatch( noticesStore );
	const ref = useCopyToClipboard( text!, () => {
		createNotice( 'info', __( 'Copied URL to clipboard.' ), {
			isDismissible: true,
			type: 'snackbar',
		} );
	} );

	return (
		<ToolbarButton
			className="components-clipboard-toolbar-button"
			ref={ ref }
			disabled={ disabled }
		>
			{ __( 'Copy URL' ) }
		</ToolbarButton>
	);
}

function FileEdit( {
	attributes,
	isSelected,
	setAttributes,
	clientId,
}: BlockEditProps< FileAttributes > ) {
	const {
		id,
		fileName,
		href,
		textLinkHref,
		textLinkTarget,
		showDownloadButton,
		downloadButtonText,
		displayPreview,
		previewHeight,
	} = attributes;
	const [ temporaryURL, setTemporaryURL ] = useTemporaryURL(
		attributes.blob
	);
	const { setUploadId, setUploadIdFromPreview, getUploadStatus } =
		useUploadId( clientId, setAttributes );
	const { media } = useSelect(
		( select ) => ( {
			media: !! id
				? select( coreStore ).getEntityRecord(
						'postType',
						'attachment',
						id,
						{ context: 'view' }
					)
				: undefined,
		} ),
		[ id ]
	);

	const { createErrorNotice } = useDispatch( noticesStore );
	const { toggleSelection } = useDispatch( blockEditorStore );
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	useUploadMediaFromBlobURL( {
		url: temporaryURL,
		onChange: onSelectFile,
		onError: ( message ) => {
			clearUpload();
			setAttributes( { href: undefined } );
			createErrorNotice( message, { type: 'snackbar' } );
		},
		onUploadStart: setUploadId,
	} );

	// Unlike the handlers above, these keep the file that the block already has
	// when the upload that would have replaced it is discarded or fails.
	const resumePreviewURL = useResumeUploadFromMarker( {
		uploadId: attributes.uploadId,
		onChange: ( newMedia ) => {
			if ( newMedia ) {
				onSelectFile( newMedia );
			} else {
				clearUpload();
			}
		},
		onError: ( message ) => {
			clearUpload();
			createErrorNotice( message, { type: 'snackbar' } );
		},
	} );

	// Show the recreated preview while a resumed upload is pending.
	const previewURL = temporaryURL || resumePreviewURL;

	function clearUpload() {
		setAttributes( { blob: undefined, uploadId: undefined } );
		setTemporaryURL( undefined );
	}

	function onSelectFile( newMedia?: MediaFile ) {
		if ( ! newMedia || ! newMedia.url ) {
			// Reset attributes.
			setAttributes( {
				href: undefined,
				fileName: undefined,
				textLinkHref: undefined,
				id: undefined,
				fileId: undefined,
				displayPreview: undefined,
				previewHeight: undefined,
				blob: undefined,
				uploadId: undefined,
			} );
			setTemporaryURL( undefined );
			return;
		}

		if ( isBlobURL( newMedia.url ) ) {
			setTemporaryURL( newMedia.url );
			setUploadIdFromPreview( newMedia.url, attributes.uploadId );
			return;
		}

		const isPdf =
			// Media Library and REST API use different properties for mime type.
			( newMedia.mime || newMedia.mime_type ) === 'application/pdf' ||
			( getFilename( newMedia.url ) as string )
				.toLowerCase()
				.endsWith( '.pdf' );
		const pdfAttributes = {
			displayPreview: isPdf
				? ( attributes.displayPreview ?? true )
				: undefined,
			previewHeight: isPdf
				? ( attributes.previewHeight ?? 600 )
				: undefined,
		};

		setAttributes( {
			href: newMedia.url,
			fileName: newMedia.title,
			textLinkHref: newMedia.url,
			id: newMedia.id,
			fileId: `wp-block-file--media-${ clientId }`,
			blob: undefined,
			uploadId: undefined,
			...pdfAttributes,
		} );
		setTemporaryURL( undefined );
	}

	function onUploadError( message: string ) {
		// The error can be about another file than the one being uploaded.
		const status = getUploadStatus();
		if ( status !== 'pending' ) {
			setAttributes( { href: undefined } );
		}
		if ( status === 'failed' ) {
			clearUpload();
		}
		createErrorNotice( message, { type: 'snackbar' } );
	}

	function changeLinkDestinationOption( newHref: string ) {
		// Choose Media File or Attachment Page (when file is in Media Library).
		setAttributes( { textLinkHref: newHref } );
	}

	function changeOpenInNewWindow( newValue: boolean ) {
		setAttributes( {
			textLinkTarget: newValue ? '_blank' : false,
		} );
	}

	function changeShowDownloadButton( newValue: boolean ) {
		setAttributes( { showDownloadButton: newValue } );
	}

	function changeDisplayPreview( newValue: boolean ) {
		setAttributes( { displayPreview: newValue } );
	}

	function handleOnResizeStop(
		_event: unknown,
		_direction: unknown,
		_elt: unknown,
		delta: { height: number }
	) {
		toggleSelection( true );

		const newHeight = parseInt(
			String( previewHeight + delta.height ),
			10
		);
		setAttributes( { previewHeight: newHeight } );
	}

	function changePreviewHeight( newValue?: number ) {
		const newHeight = Math.max(
			parseInt( String( newValue ), 10 ),
			MIN_PREVIEW_HEIGHT
		);
		setAttributes( { previewHeight: newHeight } );
	}

	const attachmentPage = media && media.link;

	const blockProps = useBlockProps( {
		className: clsx(
			!! previewURL && getAnimateClassName( { type: 'loading' } ),
			{
				'is-transient': !! previewURL,
			}
		),
	} );

	const displayPreviewInEditor = browserSupportsPdfs() && displayPreview;

	/*
	 * Rendered whether or not a file has been set, so that a file block in its
	 * setup state can be given media from the toolbar and the inspector as well
	 * as from the placeholder. The settings in `FileBlockInspector` stay behind
	 * their own condition, having nothing to configure until there is a file.
	 */
	const mediaToolbar = (
		<BlockControls group="other">
			<MediaReplaceFlow
				mediaId={ id }
				mediaURL={ href }
				accept="*"
				onSelect={ onSelectFile }
				onError={ onUploadError }
				onReset={ () => onSelectFile( undefined ) }
				name={ href ? __( 'Replace' ) : __( 'Add file' ) }
			/>
		</BlockControls>
	);

	const mediaInspectorPanel = isSelected && (
		<InspectorControls group="content">
			<ToolsPanel
				label={ __( 'File' ) }
				resetAll={ () => onSelectFile( undefined ) }
				dropdownMenuProps={ dropdownMenuProps }
			>
				<ToolsPanelItem
					label={ __( 'File' ) }
					hasValue={ () => !! href }
					onDeselect={ () => onSelectFile( undefined ) }
					isShownByDefault
				>
					<MediaControl
						mediaId={ id }
						mediaUrl={ href }
						mediaType="file"
						filename={ getFilename( href ) }
						onSelect={ onSelectFile }
						onError={ onUploadError }
						onReset={ () => onSelectFile( undefined ) }
						isUploading={ !! previewURL }
						emptyLabel={ __( 'Add file' ) }
					/>
				</ToolsPanelItem>
			</ToolsPanel>
		</InspectorControls>
	);

	if ( ! href && ! previewURL ) {
		return (
			<>
				{ mediaToolbar }
				{ mediaInspectorPanel }
				<div { ...blockProps }>
					<MediaPlaceholder
						icon={ <BlockIcon icon={ icon } /> }
						labels={ {
							title: __( 'File' ),
							instructions: __(
								'Drag and drop a file, upload, or choose from your library.'
							),
						} }
						onSelect={ onSelectFile }
						onError={ onUploadError }
						accept="*"
					/>
				</div>
			</>
		);
	}

	return (
		<>
			<FileBlockInspector
				hrefs={ {
					href: href || previewURL!,
					textLinkHref,
					attachmentPage,
				} }
				{ ...{
					openInNewWindow: !! textLinkTarget,
					showDownloadButton,
					changeLinkDestinationOption,
					changeOpenInNewWindow,
					changeShowDownloadButton,
					displayPreview,
					changeDisplayPreview,
					previewHeight,
					changePreviewHeight,
				} }
			/>
			{ mediaToolbar }
			{ mediaInspectorPanel }
			<BlockControls group="other">
				<ClipboardToolbarButton
					text={ href! }
					disabled={ isBlobURL( href ) }
				/>
			</BlockControls>
			<div { ...blockProps }>
				{ displayPreviewInEditor && (
					<ResizableBox
						size={ { height: previewHeight, width: '100%' } }
						minHeight={ MIN_PREVIEW_HEIGHT }
						maxHeight={ MAX_PREVIEW_HEIGHT }
						// The horizontal grid value must be 1 or else the width may snap during a
						// resize even though only vertical resizing is enabled.
						grid={ [ 1, 10 ] }
						enable={ {
							top: false,
							right: false,
							bottom: true,
							left: false,
							topRight: false,
							bottomRight: false,
							bottomLeft: false,
							topLeft: false,
						} }
						onResizeStart={ () => {
							toggleSelection( false );
						} }
						onResizeStop={ handleOnResizeStop }
						showHandle={ isSelected }
					>
						<object
							className="wp-block-file__preview"
							data={ href }
							type="application/pdf"
							aria-label={ __(
								'Embed of the selected PDF file.'
							) }
						/>
						{ ! isSelected && (
							<div className="wp-block-file__preview-overlay" />
						) }
					</ResizableBox>
				) }
				<div className="wp-block-file__content-wrapper">
					<RichText
						identifier="fileName"
						tagName="a"
						value={ fileName }
						placeholder={ __( 'Write file name…' ) }
						withoutInteractiveFormatting
						onChange={ ( text ) =>
							setAttributes( {
								fileName: removeAnchorTag( text as string ),
							} )
						}
						href={ textLinkHref }
					/>
					{ showDownloadButton && (
						<div className="wp-block-file__button-richtext-wrapper">
							{ /* Using RichText here instead of PlainText so that it can be styled like a button. */ }
							<RichText
								identifier="downloadButtonText"
								tagName="div" // Must be block-level or else cursor disappears.
								aria-label={ __( 'Download button text' ) }
								className={ clsx(
									'wp-block-file__button',
									__experimentalGetElementClassName(
										'button'
									)
								) }
								value={ downloadButtonText }
								withoutInteractiveFormatting
								placeholder={ __( 'Add text…' ) }
								onChange={ ( text ) =>
									setAttributes( {
										downloadButtonText: removeAnchorTag(
											text as string
										),
									} )
								}
							/>
						</div>
					) }
				</div>
			</div>
		</>
	);
}

export default FileEdit;
