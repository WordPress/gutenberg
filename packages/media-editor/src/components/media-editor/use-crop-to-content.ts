import { useCallback, useEffect, useMemo, useState } from '@wordpress/element';
import {
	getImageEdit,
	type Flip,
	type ImageEditorController,
	type ImageEditorState,
	type NormalizedRect,
	type Size,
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

const FULL_FRAME: NormalizedRect = { x: 0, y: 0, width: 1, height: 1 };

function isQuarterTurn( degrees: number ) {
	return degrees % 90 === 0;
}

function getQuarterTurns( degrees: number ) {
	return ( ( Math.round( degrees / 90 ) % 4 ) + 4 ) % 4;
}

function getImageSize( image: NonNullable< ImageEditorState[ 'image' ] > ) {
	return { width: image.naturalWidth, height: image.naturalHeight };
}

function toFractions( box: PixelBounds, size: Size ): NormalizedRect {
	return {
		x: box.x / size.width,
		y: box.y / size.height,
		width: box.width / size.width,
		height: box.height / size.height,
	};
}

function toPixels( rect: NormalizedRect, size: Size ): PixelBounds {
	return {
		x: rect.x * size.width,
		y: rect.y * size.height,
		width: rect.width * size.width,
		height: rect.height * size.height,
	};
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
 * The content's bounds as a crop area in the view the canvas shows, with
 * the image at zoom 1 and no pan, where the view is the image itself.
 *
 * The view turns the image by its rotation and then mirrors it for the
 * flip: the editor applies the flip on screen, after the rotation.
 *
 * @param bounds   The content's bounds, in source pixels.
 * @param size     The image's natural size.
 * @param rotation Clockwise rotation, a multiple of 90 degrees.
 * @param flip     The flip in force.
 * @return The crop area, as fractions of the view.
 */
export function getContentCropRect(
	bounds: PixelBounds,
	size: Size,
	rotation: number,
	flip: Flip
): NormalizedRect {
	return flipRect(
		rotateRect( toFractions( bounds, size ), getQuarterTurns( rotation ) ),
		flip
	);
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
	const turns = getQuarterTurns( edit.rotation ?? 0 );
	return toPixels(
		flipRect( rotateRect( edit.crop ?? FULL_FRAME, 4 - turns ), edit.flip ),
		getImageSize( state.image )
	);
}

/**
 * A region rounded to whole pixels and kept inside the image, to scan.
 *
 * @param region The region, in source pixels.
 * @param pixels The image's pixels.
 * @return The region on the pixel grid.
 */
function snapToPixelGrid( region: PixelBounds, pixels: PixelData ) {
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
	return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * The locked ratio as the image lies. The editor locks width / height as
 * the turned image shows it, so a quarter turn inverts it.
 *
 * @param state The editor state.
 * @return The ratio, or `undefined` for none.
 */
function getSourceAspectRatio( state: ImageEditorState ) {
	const { aspectRatio, rotation } = state;
	return aspectRatio && getQuarterTurns( rotation ) % 2 === 1
		? 1 / aspectRatio
		: aspectRatio;
}

/**
 * The box to crop to: the content's bounds, or with a ratio locked the
 * smallest box of that ratio that holds them, centred on the content and
 * kept inside the image. Content wider than the image allows at that
 * ratio gets the largest box of the ratio.
 *
 * @param bounds      The content's bounds, in source pixels.
 * @param size        The image's natural size.
 * @param aspectRatio Locked width / height in source pixels, as the image
 *                    lies, or `undefined` for none.
 * @return The box, in source pixels.
 */
export function fitContentToRatio(
	bounds: PixelBounds,
	size: Size,
	aspectRatio: number | undefined
): PixelBounds {
	if ( ! aspectRatio || aspectRatio <= 0 ) {
		return bounds;
	}
	let width = Math.max( bounds.width, bounds.height * aspectRatio );
	let height = width / aspectRatio;
	if ( width > size.width ) {
		width = size.width;
		height = width / aspectRatio;
	}
	if ( height > size.height ) {
		height = size.height;
		width = height * aspectRatio;
	}
	const clamp = ( value: number, max: number ) =>
		Math.min( Math.max( value, 0 ), max );
	return {
		x: clamp( bounds.x + ( bounds.width - width ) / 2, size.width - width ),
		y: clamp(
			bounds.y + ( bounds.height - height ) / 2,
			size.height - height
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
 * @param pixels       The image's pixels.
 * @param imageContent The whole image's content, from `getContentBounds`.
 * @param state        The editor state.
 * @return The box to crop to, in source pixels, or `null` when it would
 *         not change the crop, or the image sits at a fine rotation.
 */
export function getCropToContentTarget(
	pixels: PixelData,
	imageContent: PixelBounds | null,
	state: ImageEditorState
): PixelBounds | null {
	const region = getCropSourceRegion( state );
	if ( ! region || ! state.image || ! isQuarterTurn( state.rotation ) ) {
		return null;
	}
	const bounds = getContentBoundsInRegion(
		pixels,
		snapToPixelGrid( region, pixels ),
		imageContent
	);
	if ( ! bounds ) {
		return null;
	}
	const target = fitContentToRatio(
		bounds,
		getImageSize( state.image ),
		getSourceAspectRatio( state )
	);
	return isSameBox( target, region ) ? null : target;
}

/**
 * Put the crop on an area of the view and leave it at rest the way a
 * resize settles it: centred and scaled up, with zoom and pan holding the
 * area under it. The canvas magnifies around the centre, so an
 * off-centre crop would drift off screen.
 *
 * @param imageEditor The image editor's controller.
 * @param rect        The area, as fractions of the view at zoom 1.
 */
export function placeCropAtRest(
	imageEditor: ImageEditorController,
	rect: NormalizedRect
) {
	// Show the whole image, so the view is the image itself.
	imageEditor.setCropRect( FULL_FRAME );
	imageEditor.setZoom( 1 );
	imageEditor.setPan( { x: 0, y: 0 } );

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
}

/**
 * Finds the content inside the crop, and fits the crop to it on request:
 * the smallest crop that holds everything but a transparent or solid
 * colour background, as the "Crop to content" button offers. Looking
 * inside the crop rather than the whole image lets a second click trim a
 * background nested inside the first one, such as a card on a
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
	const imageContent = useMemo(
		() => ( pixels ? getContentBounds( pixels ) : null ),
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
		if ( ! pixels || ! imageContent ) {
			return;
		}
		const timeout = setTimeout( () => {
			const value = !! getCropToContentTarget(
				pixels,
				imageContent,
				state
			);
			setCanCrop( ( previous ) =>
				previous?.pixels === pixels && previous.value === value
					? previous
					: { pixels, value }
			);
		}, RESCAN_DELAY );
		return () => clearTimeout( timeout );
	}, [ pixels, imageContent, state ] );

	const canCropToContent =
		isQuarterTurn( state.rotation ) &&
		canCrop?.pixels === pixels &&
		canCrop.value;

	const cropToContent = useCallback( () => {
		const target =
			pixels && getCropToContentTarget( pixels, imageContent, state );
		if ( ! target || ! image ) {
			return;
		}
		beginGesture();
		placeCropAtRest(
			imageEditor,
			getContentCropRect(
				target,
				getImageSize( image ),
				state.rotation,
				state.flip
			)
		);
		endGesture();
	}, [
		pixels,
		imageContent,
		state,
		image,
		imageEditor,
		beginGesture,
		endGesture,
	] );

	return { canCropToContent, cropToContent };
}
