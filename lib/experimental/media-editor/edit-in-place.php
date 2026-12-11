<?php
/**
 * Edits attachments in place over the REST API.
 *
 * Core's `/wp/v2/media/<id>/edit` saves an edit as a new attachment. The
 * classic Edit Media screen does the opposite in `wp_save_image()`: it keeps
 * the attachment and swaps its file for a new `-e<suffix>` one, keeping the
 * previous files listed in `_wp_attachment_backup_sizes` so that
 * `wp_restore_image()` can bring them back. Only admin-ajax reaches that path.
 *
 * This file brings the same behaviour to REST, in three parts:
 *
 * - `gutenberg_media_editor_commit_image_file()` is the primitive: given a
 *   full-size image file already saved next to the current one, it does the
 *   bookkeeping `wp_save_image()` does. The backup meta is the same, so the
 *   classic screen's "Restore original image" keeps working on the result.
 * - `/wp/v2/media/<id>/edit` gains a `mode` argument. `replace` runs the same
 *   modifiers core does, then commits the result in place. The default,
 *   `copy`, is core's behaviour untouched. This is the server-side processing
 *   path.
 * - Updating an attachment (`PUT /wp/v2/media/<id>`) accepts a file the same
 *   way creating one does: as the raw body with a `Content-Disposition`
 *   header, or as a multipart `file` field. The file replaces the current one
 *   in place. This is the client-side processing path: with
 *   `generate_sub_sizes=false` the server records the new full-size file and
 *   leaves the sub-sizes to the existing `/sideload` and `/finalize` routes,
 *   as for a new upload.
 * - A `backup_original` field on the attachment (edit context) exposes the
 *   original the first in-place edit backed up, so a client can show it and
 *   restore it: with no further edits by sending its bytes back through the
 *   update above, or by naming it as the `src` of a `replace` edit to crop
 *   from the original. There is no restore route; `wp_restore_image()` stays
 *   the classic screen's.
 *
 * Together with core's `/edit` and the plugin's `POST /wp/v2/media` plus
 * sideload, that covers every combination of where the pixels are processed
 * (client or server) and where the result lands (a new attachment or this one).
 *
 * Which attachments controller class is active depends on a filter, so nothing
 * here subclasses it: the changes to core's item and `/edit` routes
 * (arguments, callbacks) are made on `rest_endpoints`, so the arguments are
 * validated and described like any other, and the field is registered with
 * `register_rest_field()`. In core they are changes to the controller's
 * `register_routes()`, `update_item()`, `edit_media_item()` and
 * `prepare_item_for_response()`, and the commit and modifier functions would be
 * shared with `wp_save_image()`. Moving this out of the experiment means a
 * `lib/compat/wordpress-7.x/` home and a backport entry.
 *
 * @package gutenberg
 */

/**
 * The image types `/edit` accepts, from
 * `WP_REST_Attachments_Controller::edit_media_item()`.
 */
const GUTENBERG_MEDIA_EDITOR_EDITABLE_IMAGE_TYPES = array( 'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif', 'image/heic' );

/**
 * Checks that an attachment is an image this file can edit.
 *
 * @param int $attachment_id Attachment ID.
 * @return true|WP_Error True when editable.
 */
function gutenberg_media_editor_check_editable_image( $attachment_id ) {
	if ( ! in_array( get_post_mime_type( $attachment_id ), GUTENBERG_MEDIA_EDITOR_EDITABLE_IMAGE_TYPES, true ) ) {
		return new WP_Error(
			'rest_cannot_edit_file_type',
			__( 'This type of file cannot be edited.', 'gutenberg' ),
			array( 'status' => 400 )
		);
	}

	$meta = wp_get_attachment_metadata( $attachment_id );
	$file = get_attached_file( $attachment_id );
	if ( ! is_array( $meta ) || empty( $meta['file'] ) || ! $file || ! file_exists( $file ) ) {
		return new WP_Error(
			'rest_unknown_attachment',
			__( 'Unable to get meta information for file.', 'gutenberg' ),
			array( 'status' => 404 )
		);
	}

	return true;
}

/**
 * Returns the path to save an edited full-size image to.
 *
 * Same naming as `wp_save_image()`: the current filename with any `-e<digits>`
 * replaced by a fresh `-e<suffix>`, bumped until the file does not exist.
 * With `IMAGE_EDIT_OVERWRITE`, once the original is backed up, later edits
 * overwrite the current edited file instead.
 *
 * @param int   $attachment_id Attachment ID.
 * @param array $backup_sizes  The `_wp_attachment_backup_sizes` meta.
 * @return string Absolute path.
 */
function gutenberg_media_editor_get_edit_file_path( $attachment_id, $backup_sizes ) {
	$path     = get_attached_file( $attachment_id );
	$basename = wp_basename( $path );
	$dirname  = dirname( $path );
	$ext      = pathinfo( $path, PATHINFO_EXTENSION );
	$filename = pathinfo( $path, PATHINFO_FILENAME );

	if ( defined( 'IMAGE_EDIT_OVERWRITE' ) && IMAGE_EDIT_OVERWRITE
		&& isset( $backup_sizes['full-orig'] ) && $backup_sizes['full-orig']['file'] !== $basename
	) {
		return $path;
	}

	$suffix = time() . wp_rand( 100, 999 );
	while ( true ) {
		$filename = preg_replace( '/-e([0-9]+)$/', '', $filename ) . "-e{$suffix}";
		$new_path = "{$dirname}/{$filename}.{$ext}";
		if ( ! file_exists( $new_path ) ) {
			return $new_path;
		}
		++$suffix;
	}
}

/**
 * Makes a saved image file the attachment's current full-size file.
 *
 * The bookkeeping half of `wp_save_image()`, for every image size: back up
 * the current files in `_wp_attachment_backup_sizes`, point the attachment at
 * the new file, regenerate the sub-sizes from it, and store the metadata. The
 * previous files stay on disk unless `IMAGE_EDIT_OVERWRITE` is set, in which
 * case files from earlier edits are deleted and only the original is kept.
 * `original_image` (the pre-scaling upload) is left alone, as core does.
 *
 * With `$generate_sub_sizes` off the sub-sizes are backed up and cleared but
 * not regenerated, for a client that produces them itself and sends them to
 * `/sideload` and `/finalize`. No image editor is loaded in that case.
 *
 * @param int    $attachment_id      Attachment ID.
 * @param string $new_path           Absolute path of the new full-size file,
 *                                   from gutenberg_media_editor_get_edit_file_path().
 * @param bool   $generate_sub_sizes Whether to regenerate the sub-sizes on the server.
 * @return array|WP_Error The new attachment metadata.
 */
function gutenberg_media_editor_commit_image_file( $attachment_id, $new_path, $generate_sub_sizes = true ) {
	$meta = wp_get_attachment_metadata( $attachment_id );
	if ( ! is_array( $meta ) || empty( $meta['file'] ) ) {
		return new WP_Error(
			'rest_unknown_attachment',
			__( 'Unable to get meta information for file.', 'gutenberg' ),
			array( 'status' => 404 )
		);
	}
	if ( ! isset( $meta['sizes'] ) || ! is_array( $meta['sizes'] ) ) {
		$meta['sizes'] = array();
	}

	$backup_sizes = get_post_meta( $attachment_id, '_wp_attachment_backup_sizes', true );
	if ( ! is_array( $backup_sizes ) ) {
		$backup_sizes = array();
	}

	$size = wp_getimagesize( $new_path );
	if ( ! $size ) {
		return new WP_Error(
			'rest_unknown_image_file_type',
			__( 'Unable to edit this image.', 'gutenberg' ),
			array( 'status' => 500 )
		);
	}

	$editor = null;
	if ( $generate_sub_sizes ) {
		$editor = wp_get_image_editor( $new_path );
		if ( is_wp_error( $editor ) ) {
			return new WP_Error(
				'rest_unknown_image_file_type',
				__( 'Unable to edit this image.', 'gutenberg' ),
				array( 'status' => 500 )
			);
		}
	}

	$overwrite = defined( 'IMAGE_EDIT_OVERWRITE' ) && IMAGE_EDIT_OVERWRITE;
	$path      = get_attached_file( $attachment_id );
	$basename  = wp_basename( $path );
	$dirname   = dirname( $path );
	// Tags the backups of files that earlier edits produced, as in core.
	$suffix = time() . wp_rand( 100, 999 );

	// Back up the current full size.
	$tag = false;
	if ( isset( $backup_sizes['full-orig'] ) ) {
		if ( ! $overwrite && $backup_sizes['full-orig']['file'] !== $basename ) {
			$tag = "full-$suffix";
		}
	} else {
		$tag = 'full-orig';
	}
	if ( $tag ) {
		$backup_sizes[ $tag ] = array(
			'width'    => $meta['width'],
			'height'   => $meta['height'],
			'filesize' => isset( $meta['filesize'] ) ? $meta['filesize'] : null,
			'file'     => $basename,
		);
	}

	if ( $path !== $new_path && ! update_attached_file( $attachment_id, $new_path ) ) {
		return new WP_Error(
			'rest_cannot_update_attachment',
			__( 'Unable to update the attachment file.', 'gutenberg' ),
			array( 'status' => 500 )
		);
	}

	$meta['file']     = _wp_relative_upload_path( $new_path );
	$meta['width']    = $size[0];
	$meta['height']   = $size[1];
	$meta['filesize'] = wp_filesize( $new_path );

	/*
	 * Sub-size files from earlier edits would otherwise be overwritten by the
	 * new sizes, or left behind. See https://core.trac.wordpress.org/ticket/32171.
	 */
	if ( $overwrite ) {
		foreach ( $meta['sizes'] as $size_data ) {
			if ( ! empty( $size_data['file'] ) && preg_match( '/-e[0-9]{13}-/', $size_data['file'] ) ) {
				wp_delete_file( path_join( $dirname, $size_data['file'] ) );
			}
		}
	}

	$additional_sizes = wp_get_additional_image_sizes();
	$resize_args      = array();
	foreach ( get_intermediate_image_sizes() as $size_name ) {
		if ( isset( $meta['sizes'][ $size_name ] ) ) {
			$tag = false;
			if ( isset( $backup_sizes[ "$size_name-orig" ] ) ) {
				if ( ! $overwrite && $backup_sizes[ "$size_name-orig" ]['file'] !== $meta['sizes'][ $size_name ]['file'] ) {
					$tag = "$size_name-$suffix";
				}
			} else {
				$tag = "$size_name-orig";
			}
			if ( $tag ) {
				$backup_sizes[ $tag ] = $meta['sizes'][ $size_name ];
			}
		}

		if ( isset( $additional_sizes[ $size_name ] ) ) {
			$width  = (int) $additional_sizes[ $size_name ]['width'];
			$height = (int) $additional_sizes[ $size_name ]['height'];
			$crop   = $additional_sizes[ $size_name ]['crop'];
		} else {
			$width  = (int) get_option( "{$size_name}_size_w" );
			$height = (int) get_option( "{$size_name}_size_h" );
			$crop   = get_option( "{$size_name}_crop" );
		}

		$resize_args[ $size_name ] = array(
			'width'  => $width,
			'height' => $height,
			'crop'   => $crop,
		);
	}

	if ( $editor ) {
		// Sizes the new image is too small for keep their previous entry, as in core.
		$meta['sizes'] = array_merge( $meta['sizes'], $editor->multi_resize( $resize_args ) );
	} else {
		// The client sideloads the new sizes; until then there are none.
		$meta['sizes'] = array();
	}

	wp_update_attachment_metadata( $attachment_id, $meta );
	update_post_meta( $attachment_id, '_wp_attachment_backup_sizes', $backup_sizes );

	return $meta;
}

/**
 * Applies `/edit` modifiers to an image editor.
 *
 * Copy of the loop in `WP_REST_Attachments_Controller::edit_media_item()`.
 * Crop arguments are percentages of the image at that point in the list.
 *
 * @param WP_Image_Editor $editor    The editor, loaded with the image.
 * @param array           $modifiers The `modifiers` request argument.
 * @return WP_Image_Editor|WP_Error The editor with the modifiers applied.
 */
function gutenberg_media_editor_apply_modifiers( WP_Image_Editor $editor, array $modifiers ) {
	// Apply any unapplied EXIF orientation so edits run in the upright frame the client previewed.
	$editor->maybe_exif_rotate();

	foreach ( $modifiers as $modifier ) {
		$args = $modifier['args'];
		switch ( $modifier['type'] ) {
			case 'flip':
				$result = $editor->flip( $args['flip']['vertical'], $args['flip']['horizontal'] );
				if ( is_wp_error( $result ) ) {
					return new WP_Error(
						'rest_image_flip_failed',
						__( 'Unable to flip this image.', 'gutenberg' ),
						array( 'status' => 500 )
					);
				}
				break;

			case 'rotate':
				// Rotation direction: clockwise vs. counterclockwise.
				$rotate = 0 - $args['angle'];
				if ( 0 !== $rotate ) {
					$result = $editor->rotate( $rotate );
					if ( is_wp_error( $result ) ) {
						return new WP_Error(
							'rest_image_rotation_failed',
							__( 'Unable to rotate this image.', 'gutenberg' ),
							array( 'status' => 500 )
						);
					}
				}
				break;

			case 'crop':
				$size   = $editor->get_size();
				$crop_x = (int) round( ( $size['width'] * $args['left'] ) / 100.0 );
				$crop_y = (int) round( ( $size['height'] * $args['top'] ) / 100.0 );
				$width  = (int) round( ( $size['width'] * $args['width'] ) / 100.0 );
				$height = (int) round( ( $size['height'] * $args['height'] ) / 100.0 );
				if ( $size['width'] !== $width || $size['height'] !== $height ) {
					$result = $editor->crop( $crop_x, $crop_y, $width, $height );
					if ( is_wp_error( $result ) ) {
						return new WP_Error(
							'rest_image_crop_failed',
							__( 'Unable to crop this image.', 'gutenberg' ),
							array( 'status' => 500 )
						);
					}
				}
				break;
		}
	}

	return $editor;
}

/**
 * The original that the first in-place edit backed up, unless the attachment
 * is serving it again.
 *
 * The same test `wp_image_editor()` uses to offer "Restore original image": a
 * `full-orig` entry whose file is not the current one.
 *
 * @param int $attachment_id Attachment ID.
 * @return array|null The `full-orig` entry of `_wp_attachment_backup_sizes`
 *                    (`file`, `width`, `height`, `filesize`), or null.
 */
function gutenberg_media_editor_get_backup_original( $attachment_id ) {
	$backup_sizes = get_post_meta( $attachment_id, '_wp_attachment_backup_sizes', true );
	if ( ! is_array( $backup_sizes ) || empty( $backup_sizes['full-orig']['file'] ) ) {
		return null;
	}

	$file = get_attached_file( $attachment_id );
	if ( ! $file || wp_basename( $file ) === $backup_sizes['full-orig']['file'] ) {
		return null;
	}

	return $backup_sizes['full-orig'];
}

/**
 * Absolute path of a backed-up file, which sits next to the current one.
 *
 * @param int    $attachment_id Attachment ID.
 * @param string $file          File name from `_wp_attachment_backup_sizes`.
 * @return string
 */
function gutenberg_media_editor_get_backup_file_path( $attachment_id, $file ) {
	return path_join( dirname( get_attached_file( $attachment_id ) ), $file );
}

/**
 * Resolves the `backup_original` field for a REST response.
 *
 * @param array $attachment Prepared attachment response data.
 * @return array|null `source_url`, `width` and `height` of the backed-up
 *                    original, or null when there is none to restore.
 */
function gutenberg_media_editor_get_backup_original_field( $attachment ) {
	$attachment_id = isset( $attachment['id'] ) ? (int) $attachment['id'] : 0;
	$backup        = $attachment_id > 0 ? gutenberg_media_editor_get_backup_original( $attachment_id ) : null;
	if ( ! $backup ) {
		return null;
	}

	$url = wp_get_attachment_url( $attachment_id );
	if ( ! $url ) {
		return null;
	}

	return array(
		'source_url' => path_join( dirname( $url ), $backup['file'] ),
		'width'      => (int) $backup['width'],
		'height'     => (int) $backup['height'],
	);
}

/**
 * Registers `backup_original` on the attachment schema, in the edit context
 * like `edit_root`.
 */
function gutenberg_media_editor_register_backup_original_field() {
	register_rest_field(
		'attachment',
		'backup_original',
		array(
			'get_callback' => 'gutenberg_media_editor_get_backup_original_field',
			'schema'       => array(
				'description' => __( 'The original full-size image that the first in-place edit backed up, or null when there is none or the attachment is serving it again.', 'gutenberg' ),
				'type'        => array( 'object', 'null' ),
				'properties'  => array(
					'source_url' => array(
						'description' => __( 'URL of the backed-up original.', 'gutenberg' ),
						'type'        => 'string',
						'format'      => 'uri',
					),
					'width'      => array(
						'description' => __( 'Width of the backed-up original in pixels.', 'gutenberg' ),
						'type'        => 'integer',
					),
					'height'     => array(
						'description' => __( 'Height of the backed-up original in pixels.', 'gutenberg' ),
						'type'        => 'integer',
					),
				),
				'context'     => array( 'edit' ),
				'readonly'    => true,
			),
		)
	);
}

/**
 * Responds with the attachment in the edit context, from whichever
 * attachments controller is active.
 *
 * @param int $attachment_id Attachment ID.
 * @return WP_REST_Response
 */
function gutenberg_media_editor_prepare_attachment_response( $attachment_id ) {
	$request = new WP_REST_Request( 'GET', '/wp/v2/media/' . $attachment_id );
	$request->set_param( 'context', 'edit' );
	return rest_do_request( $request );
}

/**
 * Checks an uploaded file against the multisite upload limits, as
 * `WP_REST_Attachments_Controller::check_upload_size()` does.
 *
 * @param int $size File size in bytes.
 * @return true|WP_Error
 */
function gutenberg_media_editor_check_upload_size( $size ) {
	if ( ! is_multisite() ) {
		return true;
	}

	if ( get_site_option( 'upload_space_check_disabled' ) ) {
		return true;
	}

	$space_left = get_upload_space_available();
	if ( $size > $space_left ) {
		return new WP_Error(
			'rest_upload_limited_space',
			__( 'Not enough space to upload. Please delete some files first.', 'gutenberg' ),
			array( 'status' => 400 )
		);
	}

	$max_upload_size = KB_IN_BYTES * get_site_option( 'fileupload_maxk', 1500 );
	if ( $size > $max_upload_size ) {
		return new WP_Error(
			'rest_upload_file_too_big',
			__( 'This file is too big to upload.', 'gutenberg' ),
			array( 'status' => 400 )
		);
	}

	if ( upload_is_user_over_quota( false ) ) {
		return new WP_Error(
			'rest_upload_user_quota_exceeded',
			__( 'You have used your space quota. Please delete files before uploading.', 'gutenberg' ),
			array( 'status' => 400 )
		);
	}

	return true;
}

/**
 * Whether a request carries a file, in either of the shapes `POST /wp/v2/media`
 * accepts: a multipart `file` field, or the raw body with a `Content-Disposition`
 * header. A JSON update has neither.
 *
 * @param WP_REST_Request $request The request.
 * @return bool
 */
function gutenberg_media_editor_request_has_file( WP_REST_Request $request ) {
	$files = $request->get_file_params();
	if ( ! empty( $files['file'] ) ) {
		return true;
	}

	$headers = $request->get_headers();
	return ! empty( $headers['content_disposition'] );
}

/**
 * Replaces the attachment's file with the one in the request, in place.
 *
 * The file has to be of the attachment's own type. Sub-sizes are regenerated
 * unless the request sets `generate_sub_sizes` to false, in which case the
 * client sends them to `/sideload` and `/finalize` afterwards.
 *
 * @param int             $attachment_id Attachment ID.
 * @param WP_REST_Request $request       The request.
 * @return true|WP_Error True when replaced.
 */
function gutenberg_media_editor_replace_file_from_request( $attachment_id, WP_REST_Request $request ) {
	$editable = gutenberg_media_editor_check_editable_image( $attachment_id );
	if ( is_wp_error( $editable ) ) {
		return $editable;
	}

	require_once ABSPATH . 'wp-admin/includes/file.php';
	require_once ABSPATH . 'wp-admin/includes/image.php';

	$files = $request->get_file_params();
	if ( ! empty( $files['file'] ) ) {
		$file = $files['file'];
		if ( ! empty( $file['error'] ) || empty( $file['tmp_name'] ) || empty( $file['name'] ) ) {
			return new WP_Error(
				'rest_upload_file_error',
				__( 'The uploaded file could not be read.', 'gutenberg' ),
				array( 'status' => 400 )
			);
		}
		$tmp_path = $file['tmp_name'];
		$filename = $file['name'];
	} else {
		$body    = $request->get_body();
		$headers = $request->get_headers();
		if ( empty( $body ) ) {
			return new WP_Error(
				'rest_upload_no_data',
				__( 'No data supplied.', 'gutenberg' ),
				array( 'status' => 400 )
			);
		}
		if ( empty( $headers['content_disposition'] ) ) {
			return new WP_Error(
				'rest_upload_no_content_disposition',
				__( 'No Content-Disposition supplied.', 'gutenberg' ),
				array( 'status' => 400 )
			);
		}
		$filename = WP_REST_Attachments_Controller::get_filename_from_disposition( $headers['content_disposition'] );
		if ( empty( $filename ) ) {
			return new WP_Error(
				'rest_upload_invalid_disposition',
				__( 'Invalid Content-Disposition supplied. Content-Disposition needs to be formatted as `attachment; filename="image.png"` or similar.', 'gutenberg' ),
				array( 'status' => 400 )
			);
		}
		$tmp_path = wp_tempnam( $filename );
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- Writing the request body to a temp file, as upload_from_data() does.
		if ( false === file_put_contents( $tmp_path, $body ) ) {
			return new WP_Error(
				'rest_upload_file_error',
				__( 'Could not write the uploaded file.', 'gutenberg' ),
				array( 'status' => 500 )
			);
		}
	}

	$size_check = gutenberg_media_editor_check_upload_size( wp_filesize( $tmp_path ) );
	if ( is_wp_error( $size_check ) ) {
		wp_delete_file( $tmp_path );
		return $size_check;
	}

	$expected_type = get_post_mime_type( $attachment_id );
	$filetype      = wp_check_filetype_and_ext( $tmp_path, $filename );
	if ( empty( $filetype['type'] ) || $filetype['type'] !== $expected_type ) {
		wp_delete_file( $tmp_path );
		return new WP_Error(
			'rest_upload_invalid_type',
			sprintf(
				/* translators: %s: MIME type, such as image/jpeg. */
				__( 'The file must be of type %s.', 'gutenberg' ),
				$expected_type
			),
			array( 'status' => 400 )
		);
	}

	$backup_sizes = get_post_meta( $attachment_id, '_wp_attachment_backup_sizes', true );
	$new_path     = gutenberg_media_editor_get_edit_file_path( $attachment_id, is_array( $backup_sizes ) ? $backup_sizes : array() );

	// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_rename -- Moving the temp file into the uploads directory, as wp_handle_upload() does.
	if ( ! rename( $tmp_path, $new_path ) ) {
		wp_delete_file( $tmp_path );
		return new WP_Error(
			'rest_upload_file_error',
			__( 'Could not move the uploaded file.', 'gutenberg' ),
			array( 'status' => 500 )
		);
	}

	// Same permissions as the uploads directory, as wp_handle_upload() sets.
	$stat  = stat( dirname( $new_path ) );
	$perms = $stat['mode'] & 0000666;
	// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_chmod
	chmod( $new_path, $perms );

	// Validated and defaulted by the argument added to the item route below.
	$meta = gutenberg_media_editor_commit_image_file( $attachment_id, $new_path, false !== $request['generate_sub_sizes'] );
	if ( is_wp_error( $meta ) ) {
		if ( get_attached_file( $attachment_id ) !== $new_path ) {
			wp_delete_file( $new_path );
		}
		return $meta;
	}

	return true;
}

/**
 * Permission check for an attachment update that carries a file: the route's
 * own check, then `upload_files`, as `/edit` requires. Requests without a file
 * only get the route's own check.
 *
 * @param WP_REST_Request $request  The request.
 * @param callable        $original The route's permission callback.
 * @return true|WP_Error
 */
function gutenberg_media_editor_update_item_with_file_permissions_check( WP_REST_Request $request, callable $original ) {
	$permission = call_user_func( $original, $request );
	if ( true !== $permission ) {
		return $permission;
	}

	if ( gutenberg_media_editor_request_has_file( $request ) && ! current_user_can( 'upload_files' ) ) {
		return new WP_Error(
			'rest_cannot_edit_image',
			__( 'Sorry, you are not allowed to upload media on this site.', 'gutenberg' ),
			array( 'status' => rest_authorization_required_code() )
		);
	}

	return true;
}

/**
 * Handles an attachment update that may carry a file, as creating one can.
 *
 * When the request has a file, it replaces the attachment's file in place and
 * then hands over to the controller's `update_item()`, so any other fields in
 * the request (the query string, for a raw body) are saved as usual. Requests
 * without a file go straight to `update_item()`.
 *
 * @param WP_REST_Request $request  The request.
 * @param callable        $original The route's callback, the controller's `update_item()`.
 * @return WP_REST_Response|WP_Error
 */
function gutenberg_media_editor_update_item_with_file( WP_REST_Request $request, callable $original ) {
	if ( gutenberg_media_editor_request_has_file( $request ) ) {
		$replaced = gutenberg_media_editor_replace_file_from_request( (int) $request['id'], $request );
		if ( is_wp_error( $replaced ) ) {
			return $replaced;
		}
	}

	return call_user_func( $original, $request );
}

/**
 * Handles `POST /wp/v2/media/<id>/edit` with the `mode` argument.
 *
 * `copy` is core's handler, unchanged. `replace` applies the modifiers to the
 * current full-size file, or to the backed-up original when `src` names it,
 * and commits the result in place, then saves the post fields `/edit` accepts
 * (`title`, `caption`, `description`, `post`, `alt_text`) on the attachment
 * itself.
 *
 * @param WP_REST_Request $request  The request.
 * @param callable        $original The route's callback, the controller's `edit_media_item()`.
 * @return WP_REST_Response|WP_Error
 */
function gutenberg_media_editor_edit_media_item( WP_REST_Request $request, callable $original ) {
	if ( 'replace' !== $request['mode'] ) {
		return call_user_func( $original, $request );
	}

	require_once ABSPATH . 'wp-admin/includes/image.php';
	require_once ABSPATH . 'wp-admin/includes/image-edit.php';

	$attachment_id = (int) $request['id'];

	$editable = gutenberg_media_editor_check_editable_image( $attachment_id );
	if ( is_wp_error( $editable ) ) {
		return $editable;
	}

	// The current full-size file, not the pre-scaling original: an in-place
	// edit replaces what the attachment serves, as the classic screen does.
	// `src` may instead name the original an earlier edit backed up, to crop
	// from that rather than from the current edit.
	$image_meta  = wp_get_attachment_metadata( $attachment_id );
	$source_path = null;
	if ( wp_image_file_matches_image_meta( $request['src'], $image_meta, $attachment_id ) ) {
		$source_path = _load_image_to_edit_path( $attachment_id );
	} else {
		$backup = gutenberg_media_editor_get_backup_original( $attachment_id );
		if ( $backup && wp_basename( strtok( (string) $request['src'], '?' ) ) === $backup['file'] ) {
			$source_path = gutenberg_media_editor_get_backup_file_path( $attachment_id, $backup['file'] );
		}
	}
	if ( ! $source_path || ! file_exists( $source_path ) ) {
		return new WP_Error(
			'rest_unknown_attachment',
			__( 'Unable to get meta information for file.', 'gutenberg' ),
			array( 'status' => 404 )
		);
	}

	$modifiers = $request['modifiers'];
	if ( empty( $modifiers ) ) {
		return new WP_Error(
			'rest_image_not_edited',
			__( 'The image was not edited. Edit the image before applying the changes.', 'gutenberg' ),
			array( 'status' => 400 )
		);
	}

	$editor = wp_get_image_editor( $source_path );
	if ( is_wp_error( $editor ) ) {
		return new WP_Error(
			'rest_unknown_image_file_type',
			__( 'Unable to edit this image.', 'gutenberg' ),
			array( 'status' => 500 )
		);
	}

	$editor = gutenberg_media_editor_apply_modifiers( $editor, $modifiers );
	if ( is_wp_error( $editor ) ) {
		return $editor;
	}

	$backup_sizes = get_post_meta( $attachment_id, '_wp_attachment_backup_sizes', true );
	$new_path     = gutenberg_media_editor_get_edit_file_path( $attachment_id, is_array( $backup_sizes ) ? $backup_sizes : array() );

	$saved = wp_save_image_file( $new_path, $editor, get_post_mime_type( $attachment_id ), $attachment_id );
	if ( ! $saved || is_wp_error( $saved ) ) {
		return new WP_Error(
			'rest_cannot_save_image',
			__( 'Unable to save the image.', 'gutenberg' ),
			array( 'status' => 500 )
		);
	}

	$meta = gutenberg_media_editor_commit_image_file( $attachment_id, $new_path );
	if ( is_wp_error( $meta ) ) {
		if ( get_attached_file( $attachment_id ) !== $new_path ) {
			wp_delete_file( $new_path );
		}
		return $meta;
	}

	// The post fields core's handler copies onto the new attachment go on
	// this one instead. A string or `{ raw }` is accepted, as for posts.
	$text_fields = array(
		'title'       => 'post_title',
		'caption'     => 'post_excerpt',
		'description' => 'post_content',
	);
	$postarr     = array();
	foreach ( $text_fields as $field => $column ) {
		if ( ! isset( $request[ $field ] ) ) {
			continue;
		}
		$value = $request[ $field ];
		if ( is_array( $value ) ) {
			$value = isset( $value['raw'] ) ? $value['raw'] : null;
		}
		if ( is_string( $value ) ) {
			$postarr[ $column ] = $value;
		}
	}
	if ( isset( $request['post'] ) ) {
		$postarr['post_parent'] = (int) $request['post'];
	}
	if ( $postarr ) {
		$postarr['ID'] = $attachment_id;
		$updated       = wp_update_post( wp_slash( $postarr ), true );
		if ( is_wp_error( $updated ) ) {
			$updated->add_data( array( 'status' => 500 ) );
			return $updated;
		}
	}
	if ( isset( $request['alt_text'] ) ) {
		update_post_meta( $attachment_id, '_wp_attachment_image_alt', wp_slash( sanitize_text_field( $request['alt_text'] ) ) );
	}

	return gutenberg_media_editor_prepare_attachment_response( $attachment_id );
}

/**
 * Whether a route handler, as registered, accepts an HTTP method.
 *
 * `rest_endpoints` runs before the server normalises `methods`, so it may be
 * a comma-separated string (`WP_REST_Server::EDITABLE`) or an array of them.
 *
 * @param array  $handler The route handler.
 * @param string $method  HTTP method.
 * @return bool
 */
function gutenberg_media_editor_handler_has_method( array $handler, $method ) {
	if ( empty( $handler['methods'] ) ) {
		return false;
	}
	$methods = (array) $handler['methods'];
	$methods = array_merge( ...array_map( static fn( $m ) => explode( ',', $m ), array_filter( $methods, 'is_string' ) ) );
	return in_array( $method, array_map( 'trim', $methods ), true );
}

/**
 * Wraps a route handler's `callback` or `permission_callback` so that the
 * original is passed to the given function as its second argument.
 *
 * @param array    $handler The route handler.
 * @param string   $key     `callback` or `permission_callback`.
 * @param callable $wrapper Function taking the request and the original callable.
 * @return array The handler with the callable replaced.
 */
function gutenberg_media_editor_wrap_handler_callback( array $handler, $key, callable $wrapper ) {
	if ( empty( $handler[ $key ] ) || ! is_callable( $handler[ $key ] ) ) {
		return $handler;
	}

	$original        = $handler[ $key ];
	$handler[ $key ] = static function ( WP_REST_Request $request ) use ( $wrapper, $original ) {
		return call_user_func( $wrapper, $request, $original );
	};

	return $handler;
}

/**
 * Adds the in-place behaviour to core's attachment routes.
 *
 * On `rest_endpoints`, which the server applies to the registered routes
 * before matching a request and when describing routes, so the added
 * arguments are validated and defaulted like any other and show in OPTIONS.
 *
 * - `/wp/v2/media/<id>`, the update handler: a `generate_sub_sizes` argument
 *   (as on create), the `upload_files` check when a file is sent, and the
 *   file replacement before `update_item()`.
 * - `/wp/v2/media/<id>/edit`: a `mode` argument; `replace` is handled here
 *   and `copy` by core's callback.
 *
 * In core these are changes to the controller's own `register_routes()`,
 * `update_item()` and `edit_media_item()`.
 *
 * @param array $endpoints The registered endpoints.
 * @return array
 */
function gutenberg_media_editor_filter_rest_endpoints( $endpoints ) {
	$item_route = '/wp/v2/media/(?P<id>[\d]+)';
	$edit_route = $item_route . '/edit';

	if ( isset( $endpoints[ $item_route ] ) ) {
		foreach ( $endpoints[ $item_route ] as $index => $handler ) {
			if ( ! is_int( $index ) || ! gutenberg_media_editor_handler_has_method( $handler, 'PUT' ) ) {
				continue;
			}
			$handler['args']['generate_sub_sizes'] = array(
				'description' => __( 'Whether to generate image sub sizes on the server. Only used when the request carries a file.', 'gutenberg' ),
				'type'        => 'boolean',
				'default'     => true,
			);
			$handler                               = gutenberg_media_editor_wrap_handler_callback( $handler, 'permission_callback', 'gutenberg_media_editor_update_item_with_file_permissions_check' );
			$handler                               = gutenberg_media_editor_wrap_handler_callback( $handler, 'callback', 'gutenberg_media_editor_update_item_with_file' );

			$endpoints[ $item_route ][ $index ] = $handler;
		}
	}

	if ( isset( $endpoints[ $edit_route ] ) ) {
		foreach ( $endpoints[ $edit_route ] as $index => $handler ) {
			if ( ! is_int( $index ) || ! gutenberg_media_editor_handler_has_method( $handler, 'POST' ) ) {
				continue;
			}
			$handler['args']['mode'] = array(
				'description' => __( 'Whether to save the edited image as a new attachment, or in place of this attachment\'s file.', 'gutenberg' ),
				'type'        => 'string',
				'enum'        => array( 'copy', 'replace' ),
				'default'     => 'copy',
			);
			$handler                 = gutenberg_media_editor_wrap_handler_callback( $handler, 'callback', 'gutenberg_media_editor_edit_media_item' );

			$endpoints[ $edit_route ][ $index ] = $handler;
		}
	}

	return $endpoints;
}

add_action( 'rest_api_init', 'gutenberg_media_editor_register_backup_original_field' );
add_filter( 'rest_endpoints', 'gutenberg_media_editor_filter_rest_endpoints' );
