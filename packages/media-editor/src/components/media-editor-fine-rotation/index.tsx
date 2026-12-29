import { __ } from '@wordpress/i18n';
import { useMediaEditor } from '../../state';
import { useCropGestureHandlers } from '../../hooks/use-crop-gesture-handlers';
import RotationRuler from '../rotation-ruler';
import {
	getFineRotationOffset,
	getRotationForOffset,
} from '../../utils/fine-rotation';

export interface MediaEditorFineRotationProps {
	/** Signal that a placement-oriented control is being adjusted. */
	onPlacementControlInteraction?: () => void;
	/**
	 * Disable the ruler. Set while the edit is saving; `RotationRuler`
	 * cancels an in-flight drag when this flips.
	 */
	disabled?: boolean;
}

/**
 * Fine-rotation slider for the media editor. It renders under the canvas so it
 * stays constrained to the canvas column at all viewport sizes. Lives
 * separately from the snap-rotate / flip buttons so the two can be placed
 * independently per viewport.
 *
 * @param props
 * @param props.onPlacementControlInteraction
 * @param props.disabled
 */
export default function MediaEditorFineRotation( {
	onPlacementControlInteraction,
	disabled = false,
}: MediaEditorFineRotationProps ) {
	const { state, setRotation, maxRotationOffset } =
		useMediaEditor().imageEditor;
	// `commitOnKeyUp: false` lets rapid arrow-key adjustments coalesce
	// into one undo entry via the gesture idle window. Pointer-up still
	// closes pointer drags immediately.
	const rotationGestureHandlers = useCropGestureHandlers( {
		commitOnKeyUp: false,
	} );

	const fineOffset = getFineRotationOffset(
		state.rotation,
		state.flip,
		maxRotationOffset
	);

	const handleRotationSlider = ( value: number ) => {
		onPlacementControlInteraction?.();
		setRotation(
			getRotationForOffset(
				state.rotation,
				state.flip,
				value,
				maxRotationOffset
			)
		);
	};

	return (
		<div
			role="presentation"
			className="media-editor-fine-rotation"
			{ ...rotationGestureHandlers }
		>
			<RotationRuler
				label={ __( 'Fine rotation' ) }
				min={ -maxRotationOffset }
				max={ maxRotationOffset }
				value={ fineOffset }
				onChange={ handleRotationSlider }
				disabled={ disabled }
			/>
		</div>
	);
}
