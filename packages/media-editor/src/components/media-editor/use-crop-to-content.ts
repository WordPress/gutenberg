import { useCallback, useEffect, useState } from '@wordpress/element';
import {
	applyImageEdit,
	getImageEdit,
	type Flip,
	type ImageEditorState,
	type NormalizedRect,
} from '@wordpress/image-editor';
import { useMediaEditor } from '../../state';
import type { ContentScan } from '../../state/use-media-editor-state';
import { useMediaEditorContext } from '../media-editor-provider';
import {
	MAX_SCAN_PIXELS,
	getContentBounds,
	loadPixels,
	type PixelBounds,
} from '../../utils/content-bounds';

interface UseCropToContentReturn {
	/**
	 * Whether the image has a transparent border to remove at all. When
	 * it has, the button stays, so a change to the crop, ratio or
	 * rotation can make it available again.
	 */
	hasContent: boolean;
	/**
	 * Whether a click would remove empty space from the crop: the crop
	 * holds all of the content and transparent space around it, the
	 * aspect ratio is free and the image sits at a quarter turn.
	 */
	canCropToContent: boolean;
	/** Fit the crop to the content, in one undo entry. */
	cropToContent: () => void;
}

const FULL_FRAME: NormalizedRect = { x: 0, y: 0, width: 1, height: 1 };

function isQuarterTurn( degrees: number ) {
	return degrees % 90 === 0;
}

function getQuarterTurns( degrees: number ) {
	return ( ( Math.round( degrees / 90 ) % 4 ) + 4 ) % 4;
}

/**
 * A rect in fractions, turned clockwise about the centre by quarter turns.
 *
 * @param rect  The rect, as fractions of its frame.
 * @param turns Quarter turns clockwise; `4 - turns` undoes them.
 * @return The rect, as fractions of the turned frame.
 */
function rotateRect( rect: NormalizedRect, turns: number ): NormalizedRect {
	let { x, y, width, height } = rect;
	for ( let turn = 0; turn < ( ( turns % 4 ) + 4 ) % 4; turn++ ) {
		// One quarter turn clockwise: (u, v) -> (1 - v, u).
		[ x, y, width, height ] = [ 1 - y - height, x, height, width ];
	}
	return { x, y, width, height };
}

function flipRect( rect: NormalizedRect, flip?: Flip ): NormalizedRect {
	return {
		...rect,
		x: flip?.horizontal ? 1 - rect.x - rect.width : rect.x,
		y: flip?.vertical ? 1 - rect.y - rect.height : rect.y,
	};
}

/**
 * The part of the image the crop keeps, in source pixels, at a quarter
 * turn. It undoes the edit's rotation and then its flip, the reverse of
 * the order `getImageEdit` applies them in.
 *
 * @param state The editor state.
 * @return The region, or `null` before an image loads.
 */
function getCropSourceRegion( state: ImageEditorState ): PixelBounds | null {
	const edit = getImageEdit( state );
	if ( ! edit || ! state.image ) {
		return null;
	}
	const { naturalWidth, naturalHeight } = state.image;
	const turns = getQuarterTurns( edit.rotation ?? 0 );
	const rect = flipRect(
		rotateRect( edit.crop ?? FULL_FRAME, 4 - turns ),
		edit.flip
	);
	return {
		x: rect.x * naturalWidth,
		y: rect.y * naturalHeight,
		width: rect.width * naturalWidth,
		height: rect.height * naturalHeight,
	};
}

// Half a pixel: closer than that, the saved image would not change.
const PIXEL_TOLERANCE = 0.5;

/**
 * Whether the region holds all of the content, and empty space besides.
 *
 * @param region  The part of the image the crop keeps, in source pixels.
 * @param content The content's bounds, in source pixels.
 */
function hasSpaceAroundContent( region: PixelBounds, content: PixelBounds ) {
	const gaps = [
		content.x - region.x,
		content.y - region.y,
		region.x + region.width - ( content.x + content.width ),
		region.y + region.height - ( content.y + content.height ),
	];
	return (
		gaps.every( ( gap ) => gap > -PIXEL_TOLERANCE ) &&
		gaps.some( ( gap ) => gap >= PIXEL_TOLERANCE )
	);
}

/**
 * The editor state "Crop to content" would leave: the crop fitted to the
 * content, centred and filling the view, as `applyImageEdit` places it.
 *
 * A click only ever removes empty space, so there is none when the crop
 * cuts into the content or fits it already, when the aspect ratio is
 * locked, or at a fine rotation. Nor is there when the new crop is so
 * close to the whole image that `getImageEdit` leaves it out, as Save
 * would then have no crop to send.
 *
 * @param content The image's content, from `getContentBounds`.
 * @param state   The editor state.
 * @return The state, or `null` when a click would change nothing.
 */
function getCropToContentState(
	content: PixelBounds | null,
	state: ImageEditorState
): ImageEditorState | null {
	const { image } = state;
	if (
		! content ||
		! image ||
		state.aspectRatio ||
		! isQuarterTurn( state.rotation )
	) {
		return null;
	}
	const edit = getImageEdit( state );
	const region = getCropSourceRegion( state );
	if ( ! edit || ! region || ! hasSpaceAroundContent( region, content ) ) {
		return null;
	}
	const turns = getQuarterTurns( edit.rotation ?? 0 );
	const crop = rotateRect(
		flipRect(
			{
				x: content.x / image.naturalWidth,
				y: content.y / image.naturalHeight,
				width: content.width / image.naturalWidth,
				height: content.height / image.naturalHeight,
			},
			edit.flip
		),
		turns
	);
	const result = applyImageEdit( state, { ...edit, crop }, { strict: true } );
	if ( ! ( 'state' in result ) || ! getImageEdit( result.state )?.crop ) {
		return null;
	}
	return result.state;
}

/**
 * The image's content, read once per image in an editing session. Only
 * the box is kept; the pixels are let go.
 *
 * @param scanRef         The session's last scan.
 * @param scanRef.current The scan, or `null` before the first.
 * @param src             The image URL.
 */
function findContent( scanRef: { current: ContentScan | null }, src: string ) {
	if ( scanRef.current?.src !== src ) {
		const scan: ContentScan = {
			src,
			content: loadPixels( src )
				.then( ( pixels ) =>
					pixels ? getContentBounds( pixels ) : null
				)
				.catch( () => {
					// The read may work next time, so don't keep it.
					if ( scanRef.current === scan ) {
						scanRef.current = null;
					}
					return null;
				} ),
		};
		scanRef.current = scan;
	}
	return scanRef.current.content;
}

/**
 * Finds the image's content once it loads, and fits the crop to it on
 * request: the smallest crop that holds everything but a fully transparent
 * border, as the "Trim transparent edges" button offers.
 */
export function useCropToContent(): UseCropToContentReturn {
	const { media } = useMediaEditorContext();
	const { imageEditor, beginGesture, endGesture, contentScanRef } =
		useMediaEditor();
	const { state } = imageEditor;
	const { image } = state;
	const src = image?.src;
	// A JPEG has no transparency, and a very large image would need too
	// much memory to read, so neither is scanned.
	const isScannable =
		!! image &&
		media?.mime_type !== 'image/jpeg' &&
		image.naturalWidth * image.naturalHeight <= MAX_SCAN_PIXELS;

	const [ found, setFound ] = useState< {
		src: string;
		content: PixelBounds | null;
	} | null >( null );

	useEffect( () => {
		if ( ! src || ! isScannable ) {
			return;
		}
		let isCurrent = true;
		findContent( contentScanRef, src ).then( ( content ) => {
			if ( isCurrent ) {
				setFound( { src, content } );
			}
		} );
		return () => {
			isCurrent = false;
		};
	}, [ src, isScannable, contentScanRef ] );

	const content =
		isScannable && found && found.src === src ? found.content : null;
	const canCropToContent = !! getCropToContentState( content, state );

	const cropToContent = useCallback( () => {
		const next = getCropToContentState( content, state );
		if ( ! next ) {
			return;
		}
		beginGesture();
		// Show the whole image first, so no step on the way is held back
		// by the crop or the zoom it replaces.
		imageEditor.setCropRect( FULL_FRAME );
		imageEditor.setZoom( 1 );
		imageEditor.setPan( { x: 0, y: 0 } );
		imageEditor.setCropRect( next.cropRect );
		imageEditor.setZoom( next.zoom );
		imageEditor.setPan( next.pan );
		endGesture();
	}, [ content, state, imageEditor, beginGesture, endGesture ] );

	return { hasContent: !! content, canCropToContent, cropToContent };
}
