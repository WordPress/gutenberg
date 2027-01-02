import { useEvent } from '@wordpress/compose';
import { useDispatch } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { useEffect, useRef } from '@wordpress/element';
import type { Block } from '@wordpress/blocks';

type ImageAttributes = Block[ 'attributes' ];

/**
 * Applies the gallery settings to images added to the gallery.
 *
 * An image block uploads its own file and sets its own size and link, so the
 * gallery waits for the attachment to load. External images only need a URL.
 *
 * @param images               The gallery's image blocks.
 * @param mediaById            The loaded attachments, by id.
 * @param buildImageAttributes Returns the attributes to set, if ready.
 */
export default function useApplyGallerySettings(
	images: Block[],
	mediaById: ReadonlyMap< unknown, unknown >,
	buildImageAttributes: (
		attributes: ImageAttributes
	) => ImageAttributes | undefined
) {
	const { __unstableMarkNextChangeAsNotPersistent, updateBlockAttributes } =
		useDispatch( blockEditorStore );
	const handledImagesRef = useRef( new Set< string >() );

	const getAttributes = useEvent( buildImageAttributes );

	useEffect( () => {
		const handledImages = handledImagesRef.current;
		// A block keeps its client ID when it moves to another gallery or is
		// restored by undo, so it gets the settings again when it comes back.
		const clientIds = new Set( images.map( ( block ) => block.clientId ) );
		handledImages.forEach( ( clientId ) => {
			if ( ! clientIds.has( clientId ) ) {
				handledImages.delete( clientId );
			}
		} );

		const changedAttributes: Record< string, ImageAttributes > = {};
		images.forEach( ( block ) => {
			if ( handledImages.has( block.clientId ) ) {
				return;
			}
			if ( block.originalContent ) {
				handledImages.add( block.clientId );
				return;
			}
			const attributes = getAttributes( block.attributes );
			if ( ! attributes ) {
				return;
			}
			handledImages.add( block.clientId );
			changedAttributes[ block.clientId ] = {
				...attributes,
				id: block.attributes.id,
				align: undefined,
			};
		} );
		const ids = Object.keys( changedAttributes );
		if ( ids.length > 0 ) {
			__unstableMarkNextChangeAsNotPersistent();
			updateBlockAttributes( ids, changedAttributes, {
				uniqueByBlock: true,
			} );
		}
	}, [
		images,
		mediaById,
		getAttributes,
		__unstableMarkNextChangeAsNotPersistent,
		updateBlockAttributes,
	] );
}
