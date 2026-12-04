import {
	useCallback,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import type {
	Flip,
	ImageEditorAction,
	ImageEditorState,
	InternalImageEditorState,
	NormalizedPoint,
	NormalizedRect,
	Size,
} from '../../core/types';
import { DEFAULT_STATE, MAX_ROTATION_OFFSET } from '../../core/constants';
import { getMaxZoom, getMinZoom } from '../../core/containment';
import {
	imageEditorReducer,
	areImageEditorStatesEqual,
	clearDisallowedEdits,
	enforceContainment,
	fitCropToLockedRatio,
	isStateDirty,
	withBaseValues,
	type ImageEditorReducerOptions,
} from '../../core/state';
import {
	buildImageEditorSetters,
	type ImageEditorSetters,
} from './build-image-editor-setters';

/**
 * Marks a controller as one `useImageEditor` made. `<ImageEditorCanvas>`
 * also calls methods that are not on the public type, so a hand-built
 * object would type-check and then fail. Nothing sets this at runtime.
 */
declare const imageEditorController: unique symbol;

/**
 * The controller the canvas and its interaction hooks use: what
 * `ImageEditorController` has, plus the methods only the canvas calls.
 */
export interface InternalImageEditorController extends ImageEditorSetters {
	readonly [ imageEditorController ]: true;
	/** The current editor state (read-only). */
	state: InternalImageEditorState;
	/**
	 * Set the loaded image (natural size and src). Replacing or clearing a
	 * loaded image starts fresh, keeping only the locked ratio.
	 */
	setImage: ( image: InternalImageEditorState[ 'image' ] ) => void;
	/**
	 * Go back to the clean state. Optionally merge partial state
	 * overrides.
	 */
	reset: ( resetState?: Partial< InternalImageEditorState > ) => void;
	/** Whether the state differs from the clean state. */
	isDirty: boolean;
	/** The smallest zoom that still covers the crop area. */
	minZoom: number;
	/** The largest zoom. Changes with the crop under `minCropSize`. */
	maxZoom: number;
	/** How far fine rotation goes either way of a quarter turn, in degrees. */
	maxRotationOffset: number;
	/** The smallest crop allowed, in source pixels. The canvas reads it for the resize floor. */
	minCropSize?: Size;
	/** Whether the image can be rotated. The canvas reads it for the R key. */
	allowRotation: boolean;
	/** Whether the image can be flipped. The canvas reads it for the H and V keys. */
	allowFlip: boolean;
	/**
	 * Called by `ImageEditorCanvas` when the viewport changes (window or canvas
	 * resize); not for consumers to call. Like `setCropRect`, except that
	 * `onChange` gets `isEdit: false`, since a viewport refit is not an
	 * edit.
	 */
	adjustCropRectForViewport: ( rect: NormalizedRect ) => void;
}

function areImagesEqual(
	a: InternalImageEditorState[ 'image' ],
	b: InternalImageEditorState[ 'image' ]
): boolean {
	return (
		a?.src === b?.src &&
		a?.naturalWidth === b?.naturalWidth &&
		a?.naturalHeight === b?.naturalHeight
	);
}

/**
 * What an editor can start from.
 */
export interface CreateImageEditorStateOptions {
	/** The image to start with, if you already have it. */
	image?: ImageEditorState[ 'image' ];
	/**
	 * A width / height ratio in source pixels to lock the crop to from the
	 * start. With an image, the crop starts as the largest box of that
	 * ratio.
	 */
	aspectRatio?: number;
}

/**
 * Build the state an editor starts from: default pan, zoom, rotation,
 * flip and crop, and no locked ratio unless you ask for one.
 *
 * @param options The image and the locked ratio to start with.
 * @return The starting state.
 */
export function createImageEditorState(
	options: CreateImageEditorStateOptions = {}
): ImageEditorState {
	const { image = null, aspectRatio } = options;
	return enforceContainment(
		fitCropToLockedRatio( {
			...DEFAULT_STATE,
			image,
			aspectRatio:
				aspectRatio && aspectRatio > 0 ? aspectRatio : undefined,
		} )
	);
}

/**
 * Options for `useInternalImageEditor`.
 *
 * Leave out `state` and `onChange` and the controller keeps its own state.
 * Pass both to keep the state yourself, for example in an editor's own
 * undo history.
 */
export interface InternalImageEditorOptions {
	/** Starting state when the controller keeps its own state. */
	initialState?: Partial< InternalImageEditorState >;
	/** The state, when you keep it yourself. */
	state?: ImageEditorState;
	/**
	 * Called with the next state, when you keep it yourself. `isEdit` is
	 * `false` for changes the person did not make, such as an image
	 * loading or the crop being refitted after a window resize, which
	 * usually should not get an undo entry.
	 */
	onChange?: (
		nextState: InternalImageEditorState,
		details: { isEdit: boolean }
	) => void;
	/** The smallest crop in source pixels, per axis. */
	minCropSize?: Size;
	/** Whether the editor rotates. Defaults to true. */
	allowRotation?: boolean;
	/** Whether the editor flips. Defaults to true. */
	allowFlip?: boolean;
}

/**
 * The hook behind `useImageEditor`. Leave out `state` and `onChange` and
 * it keeps its own state, which the package's tests and debug story use.
 *
 * @param options Starting state, or the state and change handler when
 *                you keep the state yourself.
 * @return The editor controller: state, setters and helpers.
 */
export function useInternalImageEditor(
	options: InternalImageEditorOptions = {}
): InternalImageEditorController {
	const {
		initialState,
		state: controlledState,
		onChange,
		allowRotation = true,
		allowFlip = true,
	} = options;
	const isControlled = controlledState !== undefined;

	// Keep one object while the numbers stay the same, so an inline
	// `{ width, height }` does not give a new controller on every render.
	const minWidth = options.minCropSize?.width;
	const minHeight = options.minCropSize?.height;
	const minCropSize = useMemo(
		() =>
			minWidth !== undefined && minHeight !== undefined
				? { width: minWidth, height: minHeight }
				: undefined,
		[ minWidth, minHeight ]
	);
	const reducerOptions = useMemo< ImageEditorReducerOptions >(
		() => ( { minCropSize, allowRotation, allowFlip } ),
		[ minCropSize, allowRotation, allowFlip ]
	);
	const reducerOptionsRef = useRef( reducerOptions );
	useLayoutEffect( () => {
		reducerOptionsRef.current = reducerOptions;
	}, [ reducerOptions ] );

	const [ ownState, setOwnState ] = useState< InternalImageEditorState >(
		() =>
			clearDisallowedEdits(
				enforceContainment( { ...DEFAULT_STATE, ...initialState } ),
				reducerOptions
			)
	);
	// A state the consumer passes back is usually one the editor handed
	// out, which carries the values the editor keeps for itself. One built
	// by hand does not, so fill them in rather than read them as undefined.
	const suppliedState = isControlled
		? withBaseValues( controlledState )
		: ownState;
	// Keep the supplied state above as the comparison point: adding internal
	// base values alone must not notify the consumer of a change.
	const allowedState = isControlled
		? clearDisallowedEdits( suppliedState, reducerOptions )
		: suppliedState;
	const state =
		isControlled && fitCropToLockedRatio( allowedState ) !== allowedState
			? imageEditorReducer( allowedState, {
					type: 'SET_CROP_RECT',
					payload: allowedState.cropRect,
				} )
			: allowedState;

	// The clean state `isDirty` compares against and `reset` returns to.
	// It starts as the consumer's starting state, and follows the changes
	// the person did not make (an image loading, the canvas fitting the
	// crop) until the person makes an edit. `reset` and a new image make
	// it clean again.
	const [ baseline, setBaseline ] = useState< InternalImageEditorState >(
		() => state
	);
	const hasEditedRef = useRef( false );

	// Latest state, so several setters in one event see each other's
	// output before React re-renders. Synced to the rendered state after
	// every commit.
	const latestRef = useRef( state );
	useLayoutEffect( () => {
		latestRef.current = state;
	}, [ state ] );

	const onChangeRef = useRef( onChange );
	useLayoutEffect( () => {
		onChangeRef.current = onChange;
	}, [ onChange ] );
	// Correct a supplied edit before it can be read or edited. Send the
	// correction back to the consumer without adding an undo entry.
	useLayoutEffect( () => {
		if ( ! isControlled || state === suppliedState ) {
			return;
		}
		if ( ! hasEditedRef.current ) {
			setBaseline( ( current ) =>
				areImageEditorStatesEqual( current, state ) ? current : state
			);
		}
		onChangeRef.current?.( state, { isEdit: false } );
	}, [ isControlled, state, suppliedState ] );

	const apply = useCallback(
		( action: ImageEditorAction, isEdit = true ) => {
			const next = imageEditorReducer(
				latestRef.current,
				action,
				reducerOptionsRef.current
			);
			if ( next === latestRef.current ) {
				return next;
			}
			latestRef.current = next;
			if ( isEdit ) {
				hasEditedRef.current = true;
			} else if ( ! hasEditedRef.current ) {
				setBaseline( next );
			}
			if ( isControlled ) {
				onChangeRef.current?.( next, { isEdit } );
			} else {
				setOwnState( next );
			}
			return next;
		},
		[ isControlled ]
	);

	const setImage = useCallback(
		( image: InternalImageEditorState[ 'image' ] ) => {
			const current = latestRef.current;
			if ( areImagesEqual( current.image, image ) ) {
				// A state can arrive with its image already in it and a crop
				// that does not match its locked ratio. Fit the crop now, as
				// loading the image would have.
				if ( fitCropToLockedRatio( current ) !== current ) {
					apply(
						{ type: 'SET_CROP_RECT', payload: current.cropRect },
						false
					);
				}
				return;
			}
			hasEditedRef.current = false;
			if ( current.image ) {
				// The loaded image is replaced or cleared: start fresh,
				// keeping only the locked ratio. The old pan, zoom, rotation,
				// flip and crop do not fit another image.
				apply(
					{
						type: 'RESET',
						payload: { image, aspectRatio: current.aspectRatio },
					},
					false
				);
				return;
			}
			// The first image keeps the starting state, which may be an edit
			// saved earlier or a locked ratio.
			apply( { type: 'SET_IMAGE', payload: image }, false );
		},
		[ apply ]
	);

	const reset = useCallback(
		( resetState?: Partial< InternalImageEditorState > ) => {
			const next = apply( {
				type: 'RESET',
				payload: {
					...baseline,
					image: latestRef.current.image,
					...resetState,
				},
			} );
			hasEditedRef.current = false;
			setBaseline( next );
		},
		[ apply, baseline ]
	);

	const setters = useMemo(
		() =>
			buildImageEditorSetters(
				( action ) => {
					apply( action );
				},
				() => latestRef.current,
				() =>
					getMaxZoom(
						latestRef.current,
						reducerOptionsRef.current.minCropSize
					)
			),
		[ apply ]
	);

	const isDirty = isStateDirty( state, baseline );

	// A refit after a window resize is not something the person did.
	const adjustCropRectForViewport = useCallback(
		( rect: NormalizedRect ) => {
			apply( { type: 'SET_CROP_RECT', payload: rect }, false );
		},
		[ apply ]
	);

	const minZoom = getMinZoom( state );
	const maxZoom = getMaxZoom( state, minCropSize );

	return useMemo(
		() =>
			// The brand is a type-only marker, so the real controller is
			// the one object that carries it.
			( {
				...setters,
				state,
				setImage,
				reset,
				isDirty,
				minZoom,
				maxZoom,
				maxRotationOffset: MAX_ROTATION_OFFSET,
				minCropSize,
				allowRotation,
				allowFlip,
				adjustCropRectForViewport,
			} ) as InternalImageEditorController,
		[
			setters,
			state,
			setImage,
			reset,
			isDirty,
			minZoom,
			maxZoom,
			minCropSize,
			allowRotation,
			allowFlip,
			adjustCropRectForViewport,
		]
	);
}

/**
 * The controller `useImageEditor` returns: the current state, the
 * changes a person can make, and the limits for building controls.
 */
export interface ImageEditorController {
	readonly [ imageEditorController ]: true;
	/** The current state. */
	readonly state: ImageEditorState;
	/**
	 * Whether the person has changed anything since the clean state: the
	 * state you started from, as the editor settled it before any edit.
	 */
	readonly isDirty: boolean;
	/** The smallest zoom that still covers the crop area. */
	readonly minZoom: number;
	/** The largest zoom. Changes with the crop under `minCropSize`. */
	readonly maxZoom: number;
	/** How far, in degrees, fine rotation goes either way of a quarter turn. */
	readonly maxRotationOffset: number;
	/**
	 * Load an image, or clear it with `null`. Replacing or clearing a
	 * loaded image starts fresh, keeping only the locked ratio.
	 */
	setImage: ( image: ImageEditorState[ 'image' ] ) => void;
	/**
	 * Go back to the clean state: the state you started from, as the
	 * editor settled it before the first edit. A ratio locked after that
	 * is an edit, so reset undoes it.
	 */
	reset: () => void;
	/** Move the image under the crop, in fractions of the image. */
	setPan: ( pan: NormalizedPoint ) => void;
	/** Zoom around the centre of the crop. */
	setZoom: ( zoom: number ) => void;
	/** Rotate to an angle in degrees, clockwise. */
	setRotation: ( rotation: number ) => void;
	/** Rotate a quarter turn: `1` clockwise, `-1` counter-clockwise. */
	snapRotate90: ( direction: 1 | -1 ) => void;
	/** Flip the image along each axis that is `true`. */
	setFlip: ( flip: Flip ) => void;
	/** Flip the image along one axis, or undo that. */
	toggleFlip: ( direction: 'horizontal' | 'vertical' ) => void;
	/** Set the crop area, in fractions of the view the canvas shows. */
	setCropRect: ( rect: NormalizedRect ) => void;
	/**
	 * Lock the crop to a width / height ratio in source pixels, or unlock
	 * it with `undefined`. Locking reshapes the crop to the largest box of
	 * that ratio.
	 */
	setAspectRatio: ( aspectRatio: number | undefined ) => void;
	/**
	 * Settle the crop: grow it to fill the canvas, centre it, and move and
	 * zoom the image under it so the same pixels stay framed. Call it when
	 * a change to the crop area finishes — the canvas does this itself when
	 * a drag ends, and a control that sets the crop numerically should do
	 * the same when its value is committed.
	 */
	settleCrop: () => void;
}

/**
 * Options for `useImageEditor`. The consumer keeps the state, for example
 * in its own undo history.
 */
export interface ImageEditorOptions {
	/** The current state. Start from `createImageEditorState()`. */
	state: ImageEditorState;
	/**
	 * Called with the next state. `isEdit` is `false` for changes the
	 * person did not make, such as an image loading or the crop being
	 * refitted after a window resize, which usually should not get an
	 * undo entry.
	 */
	onChange: (
		nextState: ImageEditorState,
		details: { isEdit: boolean }
	) => void;
	/**
	 * The smallest crop allowed, in source pixels. Resize handles and zoom
	 * cannot go below it. A crop set from code is not checked against it.
	 */
	minCropSize?: Size;
	/**
	 * Whether the image can be rotated. Defaults to `true`. When `false`,
	 * the rotation methods and the R key do nothing, and a rotation in a
	 * supplied state is cleared.
	 */
	allowRotation?: boolean;
	/**
	 * Whether the image can be flipped. Defaults to `true`. When `false`,
	 * the flip methods and the H and V keys do nothing, and a flip in a
	 * supplied state is cleared.
	 */
	allowFlip?: boolean;
}

/**
 * React hook for an image editor. The consumer keeps the state and gets
 * each change through `onChange`.
 *
 * @param options The state, and a function that stores the next one.
 * @return The controller: the state, the changes a person can make, and
 *         the limits for building controls.
 */
export function useImageEditor(
	options: ImageEditorOptions
): ImageEditorController {
	return useInternalImageEditor( options );
}
