import { downloadBlob } from '@wordpress/blob';
import { useDispatch, useRegistry } from '@wordpress/data';
import { store as editorStore } from '@wordpress/editor';
import { useCallback, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { fetchExportData, fetchPicture, fromBase64, messageOf } from './api.ts';
import { DocxError, fromWordPress } from './converter.ts';
import { fetchPictures, pictureAddresses } from './post-pictures.ts';
import { postAddress } from './post-address.ts';
import type { Loss } from '../core/types.ts';

export interface ExportResult {
	name: string;
	losses: Loss[];
}

/**
 * Exports the post as it is in the editor, unsaved edits included, so that an
 * export never saves (and on a published post, publishes) anything.
 *
 * @return The function that exports, what the last export reported if there is
 *         anything to tell, and a function to dismiss that.
 */
export function useExport() {
	const registry = useRegistry();
	const { createSuccessNotice, createErrorNotice, removeNotice } =
		useDispatch( noticesStore );
	const [ result, setResult ] = useState< ExportResult | null >( null );
	const isRunningRef = useRef( false );

	const exportPost = useCallback( async () => {
		if ( isRunningRef.current ) {
			return;
		}
		isRunningRef.current = true;
		removeNotice( 'docx-review-export' );
		try {
			const editor: any = registry.select( editorStore );
			const post = editor.getCurrentPostId();
			const data = await fetchExportData( post );
			const content = editor.getEditedPostContent();
			const title = editor.getEditedPostAttribute( 'title' ) as string;
			const meta = editor.getEditedPostAttribute( 'meta' );
			let { footnotes } = data;
			try {
				footnotes = JSON.parse( meta?.footnotes || '[]' );
			} catch {
				// The saved ones.
			}
			const media = await fetchPictures(
				pictureAddresses( content, footnotes, data.notes ),
				( url ) => fetchPicture( post, url )
			);
			const { bytes, losses } = fromWordPress( {
				title,
				content,
				postUrl: postAddress( editor.getPermalink() ),
				notes: data.notes,
				footnotes,
				media,
				source: data.file ? fromBase64( data.file.data ) : undefined,
			} );
			const name =
				data.file?.name ??
				`${ title.replace( /[\\/:*?"<>|]+/g, ' ' ).trim() || 'post' }.docx`;
			downloadBlob(
				name,
				bytes as BlobPart,
				'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
			);
			if ( losses.length ) {
				setResult( { name, losses } );
			} else {
				createSuccessNotice( __( 'Word document downloaded.' ), {
					type: 'snackbar',
				} );
			}
		} catch ( error ) {
			window.console.error( error );
			createErrorNotice(
				error instanceof DocxError
					? __(
							'The original Word file of this post is damaged, so the export could not use it. Your post is not changed. To export a new Word document instead, open Word import results and remove the original file.'
						)
					: messageOf(
							error,
							__(
								'The Word document could not be made. Your post is not changed. Reload the page and try again.'
							)
						),
				{ id: 'docx-review-export' }
			);
		} finally {
			isRunningRef.current = false;
		}
	}, [ registry, createSuccessNotice, createErrorNotice, removeNotice ] );
	const dismiss = useCallback( () => setResult( null ), [] );
	return { exportPost, result, dismiss };
}
