/**
 * User-friendly error messages for upload failures.
 *
 * Provides localized, human-readable messages for all error codes
 * with actionable guidance for users.
 */
import { __, sprintf } from '@wordpress/i18n';
import { ErrorCode } from './upload-error';
import { getHeicConversionAdvice } from './heic-support';

/**
 * Configuration for an error message.
 */
export interface ErrorMessageConfig {
	/** Short title describing the error type. */
	title: string;
	/** Detailed description of what happened. */
	description: string;
	/** Optional actionable guidance for the user. */
	action?: string;
}

/**
 * Gets a user-friendly error message configuration for an error code.
 *
 * @param code     The error code from UploadError.
 * @param fileName The name of the file that failed to upload.
 * @return Error message configuration with title, description, and action.
 */
export function getErrorMessage(
	code: ErrorCode | string,
	fileName: string
): ErrorMessageConfig {
	const messages: Record< string, ErrorMessageConfig > = {
		[ ErrorCode.EMPTY_FILE ]: {
			title: __( 'Empty file' ),
			description: sprintf(
				/* translators: %s: file name */
				__( '"%s" is empty.' ),
				fileName
			),
			action: __( 'Please choose a different file.' ),
		},
		[ ErrorCode.SIZE_ABOVE_LIMIT ]: {
			title: __( 'File too large' ),
			description: sprintf(
				/* translators: %s: file name */
				__( '"%s" exceeds the maximum upload size.' ),
				fileName
			),
			action: __( 'Please reduce the file size and try again.' ),
		},
		[ ErrorCode.MIME_TYPE_NOT_SUPPORTED ]: {
			title: __( 'Unsupported file type' ),
			description: sprintf(
				/* translators: %s: file name */
				__( '"%s" is not a supported file type.' ),
				fileName
			),
			action: __( 'Please upload a different file format.' ),
		},
		[ ErrorCode.MIME_TYPE_NOT_ALLOWED_FOR_USER ]: {
			title: __( 'File type not allowed' ),
			description: sprintf(
				/* translators: %s: file name */
				__( 'You are not allowed to upload "%s".' ),
				fileName
			),
			action: __( 'Please contact your site administrator.' ),
		},
		[ ErrorCode.HEIC_DECODE_ERROR ]: {
			title: __( 'HEIC decode failed' ),
			description: sprintf(
				/* translators: %s: file name */
				__( 'Failed to decode HEIC file "%s".' ),
				fileName
			),
			action: getHeicConversionAdvice(),
		},
		[ ErrorCode.IMAGE_TRANSCODING_ERROR ]: {
			title: __( 'Image processing failed' ),
			description: sprintf(
				/* translators: %s: file name */
				__( 'Failed to process "%s".' ),
				fileName
			),
			action: __( 'The image may be corrupted. Try a different file.' ),
		},
		[ ErrorCode.IMAGE_ROTATION_ERROR ]: {
			title: __( 'Image rotation failed' ),
			description: sprintf(
				/* translators: %s: file name */
				__( 'Failed to rotate "%s".' ),
				fileName
			),
			action: __( 'The image may be corrupted. Try a different file.' ),
		},
		[ ErrorCode.MEDIA_TRANSCODING_ERROR ]: {
			title: __( 'Media processing failed' ),
			description: sprintf(
				/* translators: %s: file name */
				__( 'Failed to convert "%s" to the target format.' ),
				fileName
			),
			action: __( 'The file may be corrupted. Try a different file.' ),
		},
		[ ErrorCode.MEDIA_FINALIZE_ERROR ]: {
			title: __( 'Upload failed' ),
			description: sprintf(
				/* translators: %s: file name */
				__( 'Could not finalize the upload of "%s".' ),
				fileName
			),
			action: __( 'Please try again.' ),
		},
		[ ErrorCode.STORAGE_LIMIT_REACHED ]: {
			title: __( 'Out of storage space' ),
			description: sprintf(
				/* translators: %s: file name */
				__(
					'"%s" could not be uploaded because this site is out of storage space.'
				),
				fileName
			),
			action: __( 'Delete some files or contact your administrator.' ),
		},
		[ ErrorCode.GENERAL ]: {
			title: __( 'Upload failed' ),
			description: sprintf(
				/* translators: %s: file name */
				__( 'Failed to upload "%s".' ),
				fileName
			),
			action: __( 'Please try again.' ),
		},
	};

	return (
		messages[ code ] || {
			title: __( 'Upload failed' ),
			description: sprintf(
				/* translators: %s: file name */
				__( 'Failed to upload "%s".' ),
				fileName
			),
			action: __( 'Please try again.' ),
		}
	);
}

/**
 * Gets the message for an image that uploaded without all of its image sizes.
 *
 * @param code     The error code of the failure that left a file out.
 * @param fileName The name of the uploaded file.
 * @return Message telling the user which file is incomplete, and why if known.
 */
export function getIncompleteUploadMessage(
	code: ErrorCode | string,
	fileName: string
): string {
	if ( code === ErrorCode.STORAGE_LIMIT_REACHED ) {
		return sprintf(
			/* translators: %s: file name */
			__(
				'"%s" was uploaded, but some of the image sizes could not be saved because this site is out of storage space.'
			),
			fileName
		);
	}

	return sprintf(
		/* translators: %s: file name */
		__(
			'"%s" was uploaded, but some of the image sizes could not be saved.'
		),
		fileName
	);
}

/**
 * Gets the message for a video that uploaded but is too long to convert.
 *
 * @param fileName The name of the uploaded file.
 * @return Message telling the user which video was not converted, and why.
 */
export function getVideoTooLongMessage( fileName: string ): string {
	return sprintf(
		/* translators: %s: file name */
		__(
			'"%s" was uploaded, but it is too long to convert. It may not play in every browser.'
		),
		fileName
	);
}
