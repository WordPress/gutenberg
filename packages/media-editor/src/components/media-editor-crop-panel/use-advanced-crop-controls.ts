import { useCallback, useMemo } from '@wordpress/element';
import {
	applyImageEdit,
	getImageEdit,
	getOutputSize,
	type ImageEdit,
	type ImageEditorState,
	type NormalizedRect,
	type Size,
} from '@wordpress/image-editor';
import { useMediaEditor } from '../../state';
import { useSetCropPreview } from '../../hooks/use-crop-preview';
import {
	FINE_ROTATION_STEP,
	clampFineRotationOffset,
	getFineRotationOffset,
	getRotationForOffset,
} from '../../utils/fine-rotation';
import { makeRange, type CropInputRange } from './crop-input-utils';

/** The four crop fields a person can type into. */
export type CropField = 'left' | 'top' | 'width' | 'height';

/**
 * The crop in pixels of the rotated image, measured from its top left: the
 * same rectangle `ImageEdit.crop` gives as fractions.
 */
export interface CropPixels {
	left: number;
	top: number;
	width: number;
	height: number;
}

export type AdvancedCropRanges = Record< CropField, CropInputRange >;

export interface AdvancedFineRotationConfig {
	offset: number;
	range: CropInputRange;
	step: number;
	onEdit: ( value: number ) => void;
}

export type AdvancedCropControlsState =
	| { isReady: false }
	| {
			isReady: true;
			rect: CropPixels;
			canMoveCropRect: boolean;
			ranges: AdvancedCropRanges;
			fineRotation: AdvancedFineRotationConfig;
			onPreview: ( field: CropField, value: number | null ) => void;
			onEdit: ( field: CropField, value: number ) => void;
			/**
			 * Pass to live numeric controls' `onSessionStart` so the focused
			 * edit session opens one undo boundary.
			 */
			onSessionStart: () => void;
			/**
			 * Pass to live numeric controls' `onSessionEnd` so the focused
			 * edit session closes one undo boundary.
			 */
			onSessionEnd: () => void;
	  };

export interface UseAdvancedCropControlsArgs {
	freeformCrop: boolean;
	onPlacementControlInteraction?: () => void;
}

const WHOLE_IMAGE: NormalizedRect = { x: 0, y: 0, width: 1, height: 1 };

// The Fine rotation field keeps one gesture open for as long as it has
// focus. Naming its owner lets the ruler or the canvas start their own
// gesture on a press, before the field has lost focus, without the field's
// blur then closing theirs.
const FIELD_SESSION = Symbol( 'advanced crop field' );

/** The smallest crop, in pixels, that `applyImageEdit` takes. */
const MIN_CROP_PIXELS = 1;

// 1px — absorbs sub-pixel drift from rotation/zoom that would otherwise
// leave `rect.left` at, say, 0.0003 when the user clearly placed the crop
// against the image edge. Treat anything closer than 1px to the edge as
// anchored so the width/height ranges report a clean "from edge to edge".
const EDGE_SNAP_EPSILON = 1;

interface CropGeometry {
	edit: ImageEdit;
	/** The size of the rotated image, which the crop is a part of. */
	imageSize: Size;
	rect: CropPixels;
}

function getCropGeometry( state: ImageEditorState ): CropGeometry | null {
	const edit = getImageEdit( state );
	const cropSize = getOutputSize( state );
	if ( ! edit || ! cropSize ) {
		return null;
	}
	const crop = edit.crop ?? WHOLE_IMAGE;
	// `getOutputSize` is the crop in pixels and `crop` is that same crop
	// as a fraction of the rotated image, so one over the other is the
	// rotated image's size.
	const imageSize = {
		width: cropSize.width / crop.width,
		height: cropSize.height / crop.height,
	};
	return {
		edit,
		imageSize,
		rect: {
			left: crop.x * imageSize.width,
			top: crop.y * imageSize.height,
			width: cropSize.width,
			height: cropSize.height,
		},
	};
}

function getRanges(
	rect: CropPixels,
	imageSize: Size,
	aspectRatio: number | undefined,
	freeformCrop: boolean
): AdvancedCropRanges {
	const left = makeRange( 0, imageSize.width - rect.width );
	const top = makeRange( 0, imageSize.height - rect.height );

	if ( ! freeformCrop ) {
		return {
			left,
			top,
			width: makeRange( rect.width, rect.width, false ),
			height: makeRange( rect.height, rect.height, false ),
		};
	}

	// The size grows from where the crop starts, so what is left of the
	// image from there is as far as it can go.
	const widthFromLeft =
		imageSize.width - ( rect.left < EDGE_SNAP_EPSILON ? 0 : rect.left );
	const heightFromTop =
		imageSize.height - ( rect.top < EDGE_SNAP_EPSILON ? 0 : rect.top );

	if ( ! aspectRatio || aspectRatio <= 0 ) {
		return {
			left,
			top,
			width: makeRange( MIN_CROP_PIXELS, widthFromLeft ),
			height: makeRange( MIN_CROP_PIXELS, heightFromTop ),
		};
	}

	// Under a locked ratio each side moves the other, so each is also
	// held by the room the other has.
	return {
		left,
		top,
		width: makeRange(
			Math.max( MIN_CROP_PIXELS, MIN_CROP_PIXELS * aspectRatio ),
			Math.min( widthFromLeft, heightFromTop * aspectRatio )
		),
		height: makeRange(
			Math.max( MIN_CROP_PIXELS, MIN_CROP_PIXELS / aspectRatio ),
			Math.min( heightFromTop, widthFromLeft / aspectRatio )
		),
	};
}

function editCrop(
	{ rect, imageSize }: CropGeometry,
	ranges: AdvancedCropRanges,
	field: CropField,
	value: number,
	aspectRatio: number | undefined
): CropPixels {
	const { minValue, maxValue } = ranges[ field ];
	const next = {
		...rect,
		[ field ]: Math.min( maxValue, Math.max( minValue, value ) ),
	};
	if ( aspectRatio && aspectRatio > 0 ) {
		if ( field === 'width' ) {
			next.height = next.width / aspectRatio;
		} else if ( field === 'height' ) {
			next.width = next.height * aspectRatio;
		}
	}
	// A crop within a pixel of an edge is allowed the full run from that
	// edge, so pull it back the fraction it was off by.
	next.left = Math.max(
		0,
		Math.min( next.left, imageSize.width - next.width )
	);
	next.top = Math.max(
		0,
		Math.min( next.top, imageSize.height - next.height )
	);
	return next;
}

function toEditCrop( rect: CropPixels, imageSize: Size ): NormalizedRect {
	return {
		x: rect.left / imageSize.width,
		y: rect.top / imageSize.height,
		width: rect.width / imageSize.width,
		height: rect.height / imageSize.height,
	};
}

/**
 * Hook that wires the advanced crop panel to the image editor.
 *
 * The fields read and write the crop the way the rest of the editor
 * describes an edit: `getImageEdit` gives the crop as a part of the rotated
 * image, and the session's `applyImageEdit` puts one back. So the numbers
 * shown are the numbers a save would use.
 *
 * The crop fields are draft-first: a valid draft paints a preview on the
 * canvas, and blur or Enter applies it once. Fine rotation stays live,
 * because seeing the image turn is the point.
 *
 * Returns `{ isReady: false }` until an image has loaded; the panel renders
 * nothing in that case.
 *
 * @param args                               Hook arguments.
 * @param args.freeformCrop
 * @param args.onPlacementControlInteraction
 * @return Either an unready sentinel or the panel's full data + handlers.
 */
export function useAdvancedCropControls( {
	freeformCrop,
	onPlacementControlInteraction,
}: UseAdvancedCropControlsArgs ): AdvancedCropControlsState {
	const {
		imageEditor,
		applyImageEdit: applyToSession,
		beginGesture,
		endGesture,
	} = useMediaEditor();
	const { state, setRotation, maxRotationOffset } = imageEditor;
	const { aspectRatio } = state;
	const setCropPreview = useSetCropPreview();

	const geometry = useMemo( () => getCropGeometry( state ), [ state ] );
	const ranges = useMemo(
		() =>
			geometry &&
			getRanges(
				geometry.rect,
				geometry.imageSize,
				aspectRatio,
				freeformCrop
			),
		[ geometry, aspectRatio, freeformCrop ]
	);

	// The edit that typing `value` into `field` asks for. The editor may
	// still fit its crop: under a fine rotation the corners of the rotated
	// image are empty, and a crop typed into one is moved inside.
	const getEdit = useCallback(
		( field: CropField, value: number ): ImageEdit | null =>
			geometry && ranges
				? {
						flip: geometry.edit.flip,
						rotation: geometry.edit.rotation,
						crop: toEditCrop(
							editCrop(
								geometry,
								ranges,
								field,
								value,
								aspectRatio
							),
							geometry.imageSize
						),
					}
				: null,
		[ geometry, ranges, aspectRatio ]
	);

	const onPreview = useCallback(
		( field: CropField, value: number | null ) => {
			const edit = value === null ? null : getEdit( field, value );
			// Preview what applying the edit gives, by applying it to a
			// copy: the session applies it with this same function, so
			// the preview cannot show a crop the commit then moves.
			const result = edit && applyImageEdit( state, edit );
			if ( ! result || ! ( 'state' in result ) ) {
				setCropPreview( null );
				return;
			}
			setCropPreview( getImageEdit( result.state )?.crop ?? WHOLE_IMAGE );
			onPlacementControlInteraction?.();
		},
		[ getEdit, state, setCropPreview, onPlacementControlInteraction ]
	);

	const onEdit = useCallback(
		( field: CropField, value: number ) => {
			setCropPreview( null );
			const edit = getEdit( field, value );
			if ( ! edit ) {
				return;
			}
			applyToSession( edit );
			onPlacementControlInteraction?.();
		},
		[
			getEdit,
			applyToSession,
			setCropPreview,
			onPlacementControlInteraction,
		]
	);

	const fineRotationOffset = getFineRotationOffset(
		state.rotation,
		state.flip,
		maxRotationOffset
	);

	const onFineRotationEdit = useCallback(
		( value: number ) => {
			const offset = clampFineRotationOffset( value, maxRotationOffset );
			// The same offset the image already has: nothing to turn.
			if ( Math.abs( offset - fineRotationOffset ) < 1e-6 ) {
				return;
			}
			setRotation(
				getRotationForOffset(
					state.rotation,
					state.flip,
					offset,
					maxRotationOffset
				)
			);
			onPlacementControlInteraction?.();
		},
		[
			state.rotation,
			state.flip,
			maxRotationOffset,
			fineRotationOffset,
			setRotation,
			onPlacementControlInteraction,
		]
	);

	const onSessionStart = useCallback(
		() => beginGesture( FIELD_SESSION ),
		[ beginGesture ]
	);
	const onSessionEnd = useCallback(
		() => endGesture( FIELD_SESSION ),
		[ endGesture ]
	);

	if ( ! geometry || ! ranges ) {
		return { isReady: false };
	}

	return {
		isReady: true,
		rect: geometry.rect,
		canMoveCropRect: freeformCrop,
		ranges,
		onPreview,
		onEdit,
		onSessionStart,
		onSessionEnd,
		fineRotation: {
			offset: fineRotationOffset,
			range: makeRange( -maxRotationOffset, maxRotationOffset ),
			step: FINE_ROTATION_STEP,
			onEdit: onFineRotationEdit,
		},
	};
}
