import type { ImageEditorState, NormalizedRect, Size } from './types';
import { getRotatedBBox } from './camera';

/**
 * Turn a crop given as fractions of the rotated image, the way
 * `ImageEdit.crop` is, into fractions of the view at rest: no zoom and no
 * pan. The view is the image's bounding box at the nearest quarter turn,
 * and it shares its centre with the rotated image.
 *
 * @param crop      The crop, as fractions of the rotated image.
 * @param imageSize The image's natural size.
 * @param rotation  The rotation in the state, in degrees.
 * @return The crop, as fractions of the view at rest.
 */
export function getRestingCropRect(
	crop: NormalizedRect,
	imageSize: Size,
	rotation: number
): NormalizedRect {
	const rotated = getRotatedBBox(
		imageSize.width,
		imageSize.height,
		rotation
	);
	const view = getRotatedBBox(
		imageSize.width,
		imageSize.height,
		Math.round( rotation / 90 ) * 90
	);
	return {
		x:
			( crop.x * rotated.width - ( rotated.width - view.width ) / 2 ) /
			view.width,
		y:
			( crop.y * rotated.height - ( rotated.height - view.height ) / 2 ) /
			view.height,
		width: ( crop.width * rotated.width ) / view.width,
		height: ( crop.height * rotated.height ) / view.height,
	};
}

/**
 * Where a crop given as fractions of the rotated image sits on the canvas
 * that is showing `state`: what `state.cropRect` would be if the crop were
 * set without moving or zooming the image. The reverse of how
 * `getImageEdit` reads the crop out of the state.
 *
 * @param state The editor state the canvas is showing.
 * @param crop  The crop, as fractions of the rotated image.
 * @return The crop in the state's own frame, or `null` with no image.
 */
export function getCropRectForEditCrop(
	state: ImageEditorState,
	crop: NormalizedRect
): NormalizedRect | null {
	const { image, pan, zoom, rotation } = state;
	if ( ! image || ! ( image.naturalWidth > 0 && image.naturalHeight > 0 ) ) {
		return null;
	}
	const atRest = getRestingCropRect(
		crop,
		{ width: image.naturalWidth, height: image.naturalHeight },
		rotation
	);
	return {
		x: 0.5 + pan.x - zoom / 2 + zoom * atRest.x,
		y: 0.5 + pan.y - zoom / 2 + zoom * atRest.y,
		width: zoom * atRest.width,
		height: zoom * atRest.height,
	};
}
