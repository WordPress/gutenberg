import { getBlobByURL, revokeBlobURL } from '@wordpress/blob';
import { serialize } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import type { DataRegistry } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { RichTextData } from '@wordpress/rich-text';
import { store as blockEditorStore } from '../store';
import type { MediaUploadFunction } from '../components/provider/types';

type Attachment = { id?: number; url?: string };

/**
 * Points the images with the given blob URL to the uploaded attachment, or
 * removes them if there is none. Looks into nested values, like table cells.
 *
 * @param value   Block attribute value.
 * @param blobURL The blob URL to replace.
 * @param media   The uploaded attachment.
 *
 * @return The new value, or the same value if it has no such image.
 */
function replaceInlineImage(
	value: unknown,
	blobURL: string,
	media?: Attachment
): unknown {
	if ( typeof value === 'string' || value instanceof RichTextData ) {
		const { body } = document.implementation.createHTMLDocument( '' );
		body.innerHTML = value.toString();
		const images = body.querySelectorAll( `img[src="${ blobURL }"]` );
		if ( ! images.length ) {
			return value;
		}
		images.forEach( ( image ) => {
			if ( media?.url ) {
				image.setAttribute( 'src', media.url );
				image.classList.add( `wp-image-${ media.id }` );
			} else {
				image.remove();
			}
		} );
		return typeof value === 'string'
			? body.innerHTML
			: RichTextData.fromHTMLString( body.innerHTML );
	}

	if ( ! value || typeof value !== 'object' ) {
		return value;
	}

	const items = value as Record< string, unknown >;
	const entries = Object.entries( items ).map(
		( [ key, item ] ) =>
			[ key, replaceInlineImage( item, blobURL, media ) ] as const
	);

	if ( entries.every( ( [ key, item ] ) => item === items[ key ] ) ) {
		return value;
	}

	return Array.isArray( value )
		? entries.map( ( [ , item ] ) => item )
		: Object.fromEntries( entries );
}

/**
 * Uploads the pasted images that are inline in text. Unlike an Image block, the
 * text can't upload them itself, and their blob URLs only work in this browser
 * session. Call it once the content is in the editor.
 *
 * @param content  The pasted HTML or blocks.
 * @param registry The registry the content was pasted in.
 */
export function uploadInlineImages(
	content: string | Block[],
	registry: DataRegistry
) {
	const html = typeof content === 'string' ? content : serialize( content );
	const blobURLs = new Set(
		Array.from(
			html.matchAll( /<img\b[^>]*?\ssrc="(blob:[^"]+)"/g ),
			( [ , url ] ) => url
		)
	);

	blobURLs.forEach( ( blobURL ) => {
		const file = getBlobByURL( blobURL );
		if ( ! file ) {
			return;
		}

		function finish( media?: Attachment ) {
			const { getClientIdsWithDescendants, getBlockAttributes } =
				registry.select( blockEditorStore );
			const updates: Record< string, unknown > = {};
			getClientIdsWithDescendants().forEach( ( clientId: string ) => {
				const attributes = getBlockAttributes( clientId );
				const newAttributes = replaceInlineImage(
					attributes,
					blobURL,
					media
				);
				if ( newAttributes !== attributes ) {
					updates[ clientId ] = newAttributes;
				}
			} );
			revokeBlobURL( blobURL );

			const clientIds = Object.keys( updates );
			if ( ! clientIds.length ) {
				return;
			}
			const {
				__unstableMarkNextChangeAsNotPersistent,
				updateBlockAttributes,
			} = registry.dispatch( blockEditorStore );
			// Undo should remove the pasted content, not the uploaded URL.
			__unstableMarkNextChangeAsNotPersistent();
			updateBlockAttributes( clientIds, updates, {
				uniqueByBlock: true,
			} );
		}

		function onError( message: string ) {
			finish();
			registry.dispatch( noticesStore ).createErrorNotice( message, {
				id: 'inline-image-upload-error',
				type: 'snackbar',
				explicitDismiss: true,
			} );
		}

		const mediaUpload = registry.select( blockEditorStore ).getSettings()
			.mediaUpload as MediaUploadFunction | undefined;

		if ( ! mediaUpload ) {
			onError(
				__(
					'The pasted image was removed because your account does not have permission to upload images.'
				)
			);
			return;
		}

		mediaUpload( {
			filesList: [ file ],
			allowedTypes: [ 'image' ],
			onFileChange( [ media ]: Attachment[] ) {
				// The first call has a temporary blob URL.
				if ( media?.id && media.url ) {
					finish( media );
				}
			},
			onError,
		} );
	} );
}
