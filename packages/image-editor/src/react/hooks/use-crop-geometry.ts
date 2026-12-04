import { useMemo } from '@wordpress/element';
import {
	getCropGeometrySnapshot,
	type CropPixelRect,
	type CropPixelRectBounds,
} from '../../core/crop-geometry';
import { getImageFit } from '../../core/camera';
import { getImageCropBounds } from '../../core/containment';
import type { SourceRegion } from '../../core/source-region';
import type { InternalImageEditorState } from '../../core/types';
import type { ImageEditorController } from './use-image-editor';

export type UseCropGeometryReturn =
	| {
			isReady: false;
			rect: null;
			imageBounds: null;
			sourceRegion: null;
	  }
	| {
			isReady: true;
			rect: CropPixelRect;
			imageBounds: CropPixelRectBounds;
			sourceRegion: SourceRegion;
	  };

/**
 * The crop geometry in source pixels: the rectangle the person framed, how
 * far each of its edges can reach, and the region of the source image it
 * keeps. For building numeric crop controls, or for setting a crop from
 * code.
 *
 * Reads only the controller's state, so it works wherever the controller
 * does — a sidebar panel does not have to sit inside the canvas.
 *
 * @param controller The image editor controller.
 * @return The crop rectangle, its bounds and the source region, or an
 *         unready result until an image has loaded.
 */
export function useCropGeometry(
	controller: ImageEditorController
): UseCropGeometryReturn {
	// The controller's `state` is typed as the fields a consumer may read,
	// but the object it stores also carries the base pose the editor keeps
	// for fine rotation, which the geometry math reads. See
	// `InternalImageEditorState`.
	const state = controller.state as InternalImageEditorState;

	const snapshot = useMemo( () => {
		const { image } = state;
		if ( ! image ) {
			return null;
		}
		const imageSize = {
			width: image.naturalWidth,
			height: image.naturalHeight,
		};
		// The crop bounds come back as fractions of the view, and every
		// length they are built from scales with the canvas, so the canvas
		// size cancels out. Fitting the image to its own natural size
		// therefore gives the same bounds the canvas sees, without this
		// hook having to wait for the canvas to be measured.
		const { elementSize, visualSize } = getImageFit(
			imageSize,
			imageSize,
			state.rotation
		);
		return getCropGeometrySnapshot( {
			state,
			imageSize,
			imageBounds: getImageCropBounds( state, elementSize, visualSize ),
		} );
	}, [ state ] );

	if ( ! snapshot ) {
		return {
			isReady: false,
			rect: null,
			imageBounds: null,
			sourceRegion: null,
		};
	}

	return {
		isReady: true,
		rect: snapshot.rect,
		imageBounds: snapshot.imageBounds,
		sourceRegion: snapshot.sourceRegion,
	};
}
