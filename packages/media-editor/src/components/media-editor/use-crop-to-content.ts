import { useCallback, useEffect, useMemo, useState } from '@wordpress/element';
import {
	getImageEdit,
	type Flip,
	type ImageEditorState,
	type NormalizedRect,
} from '@wordpress/image-editor';
import { useMediaEditor } from '../../state';
import {
	getContentBounds,
	getContentBoundsInRegion,
	loadPixels,
	type PixelBounds,
	type PixelData,
} from '../../utils/content-bounds';

interface UseCropToContentReturn {
	/**
	 * Whether the image has a background to remove at all, so the Crop
	 * panel shows "Crop to content".
	 */
	hasContentToCrop: boolean;
	/**
	 * Whether fitting the crop to the content would change it: the crop
	 * holds a background to remove and the image sits at a quarter turn.
	 */
	canCropToContent: boolean;
	/** Fit the crop to the content, in one undo entry. */
	cropToContent: () => void;
}

/**
 * How long the crop must hold still, in milliseconds, before the content
 * inside it is looked for again.
 */
const RESCAN_DELAY = 100;

function getQuarterTurns( degrees: number ) {
	return ( ( Math.round( degrees / 90 ) % 4 ) + 4 ) % 4;
}

/**
 * The content's bounds as a crop area in the view the canvas shows, with
 * the image at zoom 1 and no pan, where the view is the image itself.
 *
 * The view turns the image by its rotation and then mirrors it for the
 * flip: the editor applies the flip on screen, after the rotation.
 *
 * @param bounds              The content's bounds, in source pixels.
 * @param image               The image's natural size.
 * @param image.naturalWidth
 * @param image.naturalHeight
 * @param rotation            Clockwise rotation, a multiple of 90 degrees.
 * @param flip                The flip in force.
 * @return The crop area, as fractions of the view.
 */
export function getContentCropRect(
	bounds: PixelBounds,
	{
		naturalWidth,
		naturalHeight,
	}: { naturalWidth: number; naturalHeight: number },
	rotation: number,
	flip: Flip
): NormalizedRect {
	const x = bounds.x / naturalWidth;
	const y = bounds.y / naturalHeight;
	const width = bounds.width / naturalWidth;
	const height = bounds.height / naturalHeight;

	let rect: NormalizedRect;
	switch ( getQuarterTurns( rotation ) ) {
		case 1:
			rect = { x: 1 - y - height, y: x, width: height, height: width };
			break;
		case 2:
			rect = { x: 1 - x - width, y: 1 - y - height, width, height };
			break;
		case 3:
			rect = { x: y, y: 1 - x - width, width: height, height: width };
			break;
		default:
			rect = { x, y, width, height };
	}

	return {
		...rect,
		x: flip.horizontal ? 1 - rect.x - rect.width : rect.x,
		y: flip.vertical ? 1 - rect.y - rect.height : rect.y,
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
export function getCropSourceRegion(
	state: ImageEditorState
): PixelBounds | null {
	const edit = getImageEdit( state );
	if ( ! edit || ! state.image ) {
		return null;
	}
	const { naturalWidth, naturalHeight } = state.image;
	let { x, y, width, height } = edit.crop ?? {
		x: 0,
		y: 0,
		width: 1,
		height: 1,
	};
	for ( let turn = 0; turn < getQuarterTurns( edit.rotation ?? 0 ); turn++ ) {
		// One quarter turn counter-clockwise: (u, v) -> (v, 1 - u).
		[ x, y, width, height ] = [ y, 1 - x - width, height, width ];
	}
	if ( edit.flip?.horizontal ) {
		x = 1 - x - width;
	}
	if ( edit.flip?.vertical ) {
		y = 1 - y - height;
	}
	return {
		x: x * naturalWidth,
		y: y * naturalHeight,
		width: width * naturalWidth,
		height: height * naturalHeight,
	};
}

/**
 * The box to crop to: the content's bounds, or with a ratio locked the
 * smallest box of that ratio that holds them, centred on the content and
 * kept inside the image. Content wider than the image allows at that
 * ratio gets the largest box of the ratio.
 *
 * @param bounds           The content's bounds, in source pixels.
 * @param imageSize        The image's natural size.
 * @param imageSize.width
 * @param imageSize.height
 * @param aspectRatio      Locked width / height in source pixels, as the image
 *                         lies, or `undefined` for none.
 * @return The box, in source pixels.
 */
export function fitContentToRatio(
	bounds: PixelBounds,
	{
		width: imageWidth,
		height: imageHeight,
	}: { width: number; height: number },
	aspectRatio: number | undefined
): PixelBounds {
	if ( ! aspectRatio || aspectRatio <= 0 ) {
		return bounds;
	}
	let width = Math.max( bounds.width, bounds.height * aspectRatio );
	let height = width / aspectRatio;
	if ( width > imageWidth ) {
		width = imageWidth;
		height = width / aspectRatio;
	}
	if ( height > imageHeight ) {
		height = imageHeight;
		width = height * aspectRatio;
	}
	const clamp = ( value: number, max: number ) =>
		Math.min( Math.max( value, 0 ), max );
	return {
		x: clamp( bounds.x + ( bounds.width - width ) / 2, imageWidth - width ),
		y: clamp(
			bounds.y + ( bounds.height - height ) / 2,
			imageHeight - height
		),
		width,
		height,
	};
}

function isSameBox( a: PixelBounds, b: PixelBounds ) {
	// Half a pixel: closer than that, the saved image would not change.
	return (
		Math.abs( a.x - b.x ) < 0.5 &&
		Math.abs( a.y - b.y ) < 0.5 &&
		Math.abs( a.x + a.width - ( b.x + b.width ) ) < 0.5 &&
		Math.abs( a.y + a.height - ( b.y + b.height ) ) < 0.5
	);
}

/**
 * Where "Crop to content" would put the crop, given the current one.
 *
 * @param pixels The image's pixels.
 * @param state  The editor state.
 * @return The box to crop to, in source pixels, or `null` when it would
 *         not change the crop, or the image sits at a fine rotation.
 */
export function getCropToContentTarget(
	pixels: PixelData,
	state: ImageEditorState
): PixelBounds | null {
	const region = getCropSourceRegion( state );
	if ( ! region || ! state.image || state.rotation % 90 !== 0 ) {
		return null;
	}
	const left = Math.max( 0, Math.round( region.x ) );
	const top = Math.max( 0, Math.round( region.y ) );
	const right = Math.min(
		pixels.width,
		Math.round( region.x + region.width )
	);
	const bottom = Math.min(
		pixels.height,
		Math.round( region.y + region.height )
	);
	const bounds = getContentBoundsInRegion( pixels, {
		x: left,
		y: top,
		width: right - left,
		height: bottom - top,
	} );
	if ( ! bounds ) {
		return null;
	}
	// A locked ratio is width / height as the turned image shows it.
	const ratio =
		state.aspectRatio && getQuarterTurns( state.rotation ) % 2 === 1
			? 1 / state.aspectRatio
			: state.aspectRatio;
	const target = fitContentToRatio(
		bounds,
		{ width: state.image.naturalWidth, height: state.image.naturalHeight },
		ratio
	);
	return isSameBox( target, region ) ? null : target;
}

/**
 * Finds the content inside the crop, and fits the crop to it on request:
 * the smallest crop that holds everything but a transparent or solid
 * colour background, as the Crop panel's "Crop to content" button offers.
 * Looking inside the crop rather than the whole image lets a second click
 * trim a background nested inside the first one, such as a card on a
 * transparent canvas.
 */
export function useCropToContent(): UseCropToContentReturn {
	const { imageEditor, beginGesture, endGesture } = useMediaEditor();
	const { state } = imageEditor;
	const image = state.image;
	const src = image?.src;

	const [ loaded, setLoaded ] = useState< {
		src: string;
		pixels: PixelData | null;
	} | null >( null );

	useEffect( () => {
		if ( ! src ) {
			return;
		}
		let isCurrent = true;
		loadPixels( src )
			.catch( () => null )
			.then( ( pixels ) => {
				if ( isCurrent ) {
					setLoaded( { src, pixels } );
				}
			} );
		return () => {
			isCurrent = false;
		};
	}, [ src ] );

	const pixels = loaded && loaded.src === src ? loaded.pixels : null;
	const hasContentToCrop = useMemo(
		() => !! pixels && !! getContentBounds( pixels ),
		[ pixels ]
	);

	// Whether the button is enabled follows the crop after it holds still,
	// so a drag does not scan the image on every move. Until then the last
	// answer stands, so the button does not flicker; a click always checks
	// the crop as it is.
	const [ canCrop, setCanCrop ] = useState< {
		pixels: PixelData;
		value: boolean;
	} | null >( null );
	useEffect( () => {
		if ( ! pixels || ! hasContentToCrop ) {
			return;
		}
		const timeout = setTimeout(
			() =>
				setCanCrop( {
					pixels,
					value: !! getCropToContentTarget( pixels, state ),
				} ),
			RESCAN_DELAY
		);
		return () => clearTimeout( timeout );
	}, [ pixels, hasContentToCrop, state ] );

	const canCropToContent =
		state.rotation % 90 === 0 &&
		!! canCrop &&
		canCrop.pixels === pixels &&
		canCrop.value;

	const cropToContent = useCallback( () => {
		const target = pixels && getCropToContentTarget( pixels, state );
		if ( ! target || ! image ) {
			return;
		}
		const { rotation, flip } = state;
		beginGesture();
		// Show the whole image, so the view is the image itself.
		imageEditor.setCropRect( { x: 0, y: 0, width: 1, height: 1 } );
		imageEditor.setZoom( 1 );
		imageEditor.setPan( { x: 0, y: 0 } );
		// Leave the crop at rest the way a resize settles it: centred and
		// scaled up, with zoom and pan holding the content under it. The
		// canvas magnifies around the centre, so an off-centre crop would
		// drift off screen.
		const rect = getContentCropRect( target, image, rotation, flip );
		const scale = Math.min(
			1 / Math.max( rect.width, rect.height ),
			imageEditor.maxZoom
		);
		const width = rect.width * scale;
		const height = rect.height * scale;
		imageEditor.setCropRect( {
			x: ( 1 - width ) / 2,
			y: ( 1 - height ) / 2,
			width,
			height,
		} );
		imageEditor.setZoom( scale );
		imageEditor.setPan( {
			x: ( 0.5 - ( rect.x + rect.width / 2 ) ) * scale,
			y: ( 0.5 - ( rect.y + rect.height / 2 ) ) * scale,
		} );
		endGesture();
	}, [ pixels, state, image, imageEditor, beginGesture, endGesture ] );

	return { hasContentToCrop, canCropToContent, cropToContent };
}
