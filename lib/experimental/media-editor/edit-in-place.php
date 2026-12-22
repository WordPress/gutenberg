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
 * - `mode=restore` on the same route wraps `wp_restore_image()`, which puts
 *   the backed-up original and its sizes back under their own names. Core's
 *   image editor AJAX action has the same `restore` beside `save`. An
 *   attachment that can be restored carries a `wp:action-restore-original`
 *   link in the edit context, the way core advertises other available
 *   actions; nothing about the backup itself is exposed.
 *
 * The pixels are processed on the server here. An in-place edit processed in
 * the browser is not covered; it would send its files through `/sideload` and
 * `/finalize` and reuse the commit bookkeeping and the restore mode.
 *
 * Which attachments controller class is active depends on a filter, so nothing
 * here subclasses it: the change to core's `/edit` route (argument, callback)
 * is made on `rest_endpoints`, so the argument is validated and described
 * like any other, and the link rides `rest_prepare_attachment`. In core they
 * are changes to the controller's `register_routes()`, `edit_media_item()` and
 * `prepare_links()`, and the commit and modifier functions would be shared
 * with `wp_save_image()`. Moving this out of the experiment means a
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
 * @param int    $attachment_id Attachment ID.
 * @param string $new_path      Absolute path of the new full-size file,
 *                              from gutenberg_media_editor_get_edit_file_path().
 * @return array|WP_Error The new attachment metadata.
 */
function gutenberg_media_editor_commit_image_file( $attachment_id, $new_path ) {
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

	$editor = wp_get_image_editor( $new_path );
	if ( is_wp_error( $editor ) ) {
		return new WP_Error(
			'rest_unknown_image_file_type',
			__( 'Unable to edit this image.', 'gutenberg' ),
			array( 'status' => 500 )
		);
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

	// Sizes the new image is too small for keep their previous entry, as in core.
	$meta['sizes'] = array_merge( $meta['sizes'], $editor->multi_resize( $resize_args ) );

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
 * Restores the backed-up original and its sizes.
 *
 * @param int $attachment_id Attachment ID.
 * @return true|WP_Error True when restored.
 */
function gutenberg_media_editor_restore_image( $attachment_id ) {
	if ( ! gutenberg_media_editor_get_backup_original( $attachment_id ) ) {
		return new WP_Error(
			'rest_no_image_backup',
			__( 'There is no original image to restore.', 'gutenberg' ),
			array( 'status' => 400 )
		);
	}

	require_once ABSPATH . 'wp-admin/includes/image-edit.php';
	$result = wp_restore_image( $attachment_id );
	if ( ! empty( $result->error ) ) {
		return new WP_Error(
			'rest_cannot_restore_image',
			$result->error,
			array( 'status' => 500 )
		);
	}

	return true;
}

/**
 * The relation of the link that marks an attachment as restorable.
 */
const GUTENBERG_MEDIA_EDITOR_RESTORE_LINK_REL = 'https://api.w.org/action-restore-original';

/**
 * Adds the `wp:action-restore-original` link to an attachment that has a
 * backed-up original, for a user who may edit it. Edit context only, like
 * core's other `wp:action-*` links; its href is the `/edit` route the
 * `restore` mode is sent to.
 *
 * @param WP_REST_Response $response REST response.
 * @param WP_Post          $post     Attachment post.
 * @param WP_REST_Request  $request  REST request.
 * @return WP_REST_Response
 */
function gutenberg_media_editor_add_restore_link( $response, $post, $request ) {
	if ( 'edit' !== $request['context'] ) {
		return $response;
	}
	// `rest_prepare_attachment` runs twice per attachment (the posts
	// controller's `prepare_item_for_response()` and the attachments
	// controller wrapping it) and `add_link()` appends unconditionally.
	$links = $response->get_links();
	if ( isset( $links[ GUTENBERG_MEDIA_EDITOR_RESTORE_LINK_REL ] ) ) {
		return $response;
	}
	if ( ! current_user_can( 'upload_files' ) || ! current_user_can( 'edit_post', $post->ID ) ) {
		return $response;
	}
	if ( ! gutenberg_media_editor_get_backup_original( $post->ID ) ) {
		return $response;
	}

	$response->add_link(
		GUTENBERG_MEDIA_EDITOR_RESTORE_LINK_REL,
		rest_url( 'wp/v2/media/' . $post->ID . '/edit' )
	);

	return $response;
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
 * Handles `POST /wp/v2/media/<id>/edit` with the `mode` argument.
 *
 * `copy` is core's handler, unchanged. `replace` applies the modifiers to the
 * current full-size file and commits the result in place, then saves the post
 * fields `/edit` accepts (`title`, `caption`, `description`, `post`,
 * `alt_text`) on the attachment itself. `restore` puts the backed-up original
 * back; it takes no modifiers.
 *
 * @param WP_REST_Request $request  The request.
 * @param callable        $original The route's callback, the controller's `edit_media_item()`.
 * @return WP_REST_Response|WP_Error
 */
function gutenberg_media_editor_edit_media_item( WP_REST_Request $request, callable $original ) {
	$attachment_id = (int) $request['id'];

	if ( 'restore' === $request['mode'] ) {
		$restored = gutenberg_media_editor_restore_image( $attachment_id );
		if ( is_wp_error( $restored ) ) {
			return $restored;
		}
		return gutenberg_media_editor_prepare_attachment_response( $attachment_id );
	}

	if ( 'replace' !== $request['mode'] ) {
		return call_user_func( $original, $request );
	}

	require_once ABSPATH . 'wp-admin/includes/image.php';
	require_once ABSPATH . 'wp-admin/includes/image-edit.php';

	$editable = gutenberg_media_editor_check_editable_image( $attachment_id );
	if ( is_wp_error( $editable ) ) {
		return $editable;
	}

	$image_meta = wp_get_attachment_metadata( $attachment_id );
	if ( ! wp_image_file_matches_image_meta( $request['src'], $image_meta, $attachment_id ) ) {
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

	// The current full-size file, not the pre-scaling original: an in-place
	// edit replaces what the attachment serves, as the classic screen does.
	$editor = wp_get_image_editor( _load_image_to_edit_path( $attachment_id ) );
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
 * Wraps a route handler's callback so that the original is passed to the
 * given function as its second argument.
 *
 * @param array    $handler The route handler.
 * @param string   $key     The handler key holding the callable, `callback`.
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
 * Adds the `mode` argument to core's `/wp/v2/media/<id>/edit` route.
 *
 * On `rest_endpoints`, which the server applies to the registered routes
 * before matching a request and when describing routes, so the added
 * argument is validated and defaulted like any other and shows in OPTIONS.
 * `replace` and `restore` are handled here and `copy` by core's callback.
 *
 * In core these are changes to the controller's own `register_routes()` and
 * `edit_media_item()`.
 *
 * @param array $endpoints The registered endpoints.
 * @return array
 */
function gutenberg_media_editor_filter_rest_endpoints( $endpoints ) {
	$edit_route = '/wp/v2/media/(?P<id>[\d]+)/edit';

	if ( isset( $endpoints[ $edit_route ] ) ) {
		foreach ( $endpoints[ $edit_route ] as $index => $handler ) {
			if ( ! is_int( $index ) || ! gutenberg_media_editor_handler_has_method( $handler, 'POST' ) ) {
				continue;
			}
			$handler['args']['mode'] = array(
				'description' => __( 'Whether to save the edited image as a new attachment, in place of this attachment\'s file, or to restore the original this attachment\'s file replaced.', 'gutenberg' ),
				'type'        => 'string',
				'enum'        => array( 'copy', 'replace', 'restore' ),
				'default'     => 'copy',
			);
			$handler                 = gutenberg_media_editor_wrap_handler_callback( $handler, 'callback', 'gutenberg_media_editor_edit_media_item' );

			$endpoints[ $edit_route ][ $index ] = $handler;
		}
	}

	return $endpoints;
}

add_filter( 'rest_prepare_attachment', 'gutenberg_media_editor_add_restore_link', 10, 3 );
add_filter( 'rest_endpoints', 'gutenberg_media_editor_filter_rest_endpoints' );
