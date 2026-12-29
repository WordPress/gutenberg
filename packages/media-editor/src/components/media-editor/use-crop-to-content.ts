import { useCallback, useEffect, useState } from '@wordpress/element';
import type {
	Flip,
	ImageEditorState,
	NormalizedRect,
} from '@wordpress/image-editor';
import { useMediaEditor } from '../../state';
import {
	loadContentBounds,
	type PixelBounds,
} from '../../utils/content-bounds';

interface UseCropToContentReturn {
	/**
	 * Whether the crop can be fitted to the content: the image has a
	 * background to remove and sits at a quarter turn.
	 */
	canCropToContent: boolean;
	/** Fit the crop to the content, in one undo entry. */
	cropToContent: () => void;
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
	switch ( ( ( Math.round( rotation / 90 ) % 4 ) + 4 ) % 4 ) {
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

function isQuarterTurn( state: ImageEditorState ) {
	return state.rotation % 90 === 0;
}

/**
 * Finds the image's content once it loads, and fits the crop to it on
 * request: the smallest crop that holds everything but a transparent or
 * white background, as the Crop panel's "Crop to content" button offers.
 */
export function useCropToContent(): UseCropToContentReturn {
	const session = useMediaEditor();
	const { imageEditor, beginGesture, endGesture, setAspectRatioValue } =
		session;
	const image = imageEditor.state.image;
	const src = image?.src;

	const [ result, setResult ] = useState< {
		src: string;
		bounds: PixelBounds | null;
	} | null >( null );

	useEffect( () => {
		if ( ! src ) {
			return;
		}
		let isCurrent = true;
		loadContentBounds( src )
			.catch( () => null )
			.then( ( bounds ) => {
				if ( isCurrent ) {
					setResult( { src, bounds } );
				}
			} );
		return () => {
			isCurrent = false;
		};
	}, [ src ] );

	const bounds = result && result.src === src ? result.bounds : null;
	const canCropToContent =
		!! bounds && !! image && isQuarterTurn( imageEditor.state );

	const cropToContent = useCallback( () => {
		if ( ! bounds || ! image || ! isQuarterTurn( imageEditor.state ) ) {
			return;
		}
		const { rotation, flip } = imageEditor.state;
		beginGesture();
		// A locked ratio would reshape the content's box.
		setAspectRatioValue( '0' );
		// Show the whole image, so the view is the image itself.
		imageEditor.setCropRect( { x: 0, y: 0, width: 1, height: 1 } );
		imageEditor.setZoom( 1 );
		imageEditor.setPan( { x: 0, y: 0 } );
		// Leave the crop at rest the way a resize settles it: centred and
		// scaled up, with zoom and pan holding the content under it. The
		// canvas magnifies around the centre, so an off-centre crop would
		// drift off screen.
		const rect = getContentCropRect( bounds, image, rotation, flip );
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
	}, [
		bounds,
		image,
		imageEditor,
		beginGesture,
		endGesture,
		setAspectRatioValue,
	] );

	return { canCropToContent, cropToContent };
}
