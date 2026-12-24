<?php
/**
 * WordPress 7.3 compatibility: preload paths for the block editor.
 *
 * @package gutenberg
 */

/**
 * Adds the fields new in WordPress 7.3 to the preloaded REST API index.
 *
 * The preloaded list must match the one in packages/core-data/src/entities.ts
 * (same fields, same order) or the browser discards the preloaded response.
 *
 * @since 7.3.0
 *
 * @param array<int|string, mixed> $paths REST API paths to preload.
 * @return array<int|string, mixed> Filtered preload paths.
 */
function gutenberg_block_editor_preload_paths_7_3( array $paths ): array {
	foreach ( $paths as $key => $path ) {
		if (
			is_string( $path ) &&
			str_starts_with( $path, '/?_fields=' ) &&
			! str_contains( $path, ',video_keep_original,' )
		) {
			$paths[ $key ] = str_replace( ',url,', ',url,video_keep_original,', $path );
		}
	}

	return $paths;
}
// After the 7.2 filter, which replaces the whole list of fields.
add_filter( 'block_editor_rest_api_preload_paths', 'gutenberg_block_editor_preload_paths_7_3', 11 );
