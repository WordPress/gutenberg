/**
 * Removes images with inline `data:` sources.
 *
 * In inline paste mode there is no upload step, so an image embedded as a
 * `data:` URL would be saved as base64 in the post content instead of being
 * uploaded to the media library. Dropping it here keeps multi-megabyte
 * base64 payloads out of `post_content`.
 *
 * @param node The node to check.
 */
export default function dataImageRemover( node: Node ): void {
	if ( node.nodeName !== 'IMG' ) {
		return;
	}

	const img = node as HTMLImageElement;

	if ( img.src.indexOf( 'data:' ) === 0 ) {
		img.parentNode!.removeChild( img );
	}
}
