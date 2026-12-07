import {
	__experimentalInputControlSuffixWrapper as InputControlSuffixWrapper,
	PanelBody,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { CROP_CONTROL_ATTR } from '../../hooks/use-crop-gesture-handlers';
import CropInput from './crop-input';
import { useAdvancedCropControls } from './use-advanced-crop-controls';

interface CropAdvancedPanelProps {
	freeformCrop: boolean;
	onPlacementControlInteraction?: () => void;
	disabled?: boolean;
}

const DEGREE_SUFFIX = <InputControlSuffixWrapper>°</InputControlSuffixWrapper>;

export default function CropAdvancedPanel( {
	freeformCrop,
	onPlacementControlInteraction,
	disabled = false,
}: CropAdvancedPanelProps ) {
	const controls = useAdvancedCropControls( {
		freeformCrop,
		onPlacementControlInteraction,
	} );

	if ( ! controls.isReady ) {
		return null;
	}

	const {
		rect,
		ranges,
		fineRotation,
		onPreview,
		onEdit,
		onSessionStart,
		onSessionEnd,
		canMoveCropRect,
	} = controls;
	// `rect` is worked out again whenever the editor's state changes, so
	// it tells a field that what it was editing has changed under it.

	return (
		<PanelBody
			title={ __( 'Advanced' ) }
			initialOpen={ false }
			className="media-editor-crop-advanced-panel"
		>
			{ /*
			 * Marked as a crop control so the editor's undo shortcut works
			 * from these fields. It does not take the gesture handlers the
			 * other crop controls use: each field here groups its own
			 * changes, and those handlers close whichever gesture is open.
			 */ }
			<Stack
				direction="column"
				gap="sm"
				{ ...{ [ CROP_CONTROL_ATTR ]: true } }
			>
				<CropInput
					label={ __( 'Fine rotation' ) }
					aria-label={ __( 'Fine rotation angle' ) }
					value={ fineRotation.offset }
					range={ fineRotation.range }
					step={ fineRotation.step }
					commitStep={ fineRotation.step }
					suffix={ DEGREE_SUFFIX }
					disabled={ disabled }
					onCommit={ fineRotation.onEdit }
					onSessionStart={ onSessionStart }
					onSessionEnd={ onSessionEnd }
				/>
				<Stack
					className="media-editor-crop-advanced-panel__row"
					direction="row"
					gap="sm"
					align="flex-start"
				>
					<CropInput
						label={ __( 'X' ) }
						// The accessible name starts with the label on
						// screen, so someone using speech input can ask
						// for the field by what they see.
						aria-label={ __( 'X (horizontal crop position)' ) }
						value={ rect.left }
						range={ ranges.left }
						disabled={
							disabled ||
							! canMoveCropRect ||
							! ranges.left.isEditable
						}
						commitOnChange={ false }
						onPreview={ ( value ) => onPreview( 'left', value ) }
						onCommit={ ( value ) => onEdit( 'left', value ) }
						resyncKey={ rect }
					/>
					<CropInput
						label={ __( 'Y' ) }
						aria-label={ __( 'Y (vertical crop position)' ) }
						value={ rect.top }
						range={ ranges.top }
						disabled={
							disabled ||
							! canMoveCropRect ||
							! ranges.top.isEditable
						}
						commitOnChange={ false }
						onPreview={ ( value ) => onPreview( 'top', value ) }
						onCommit={ ( value ) => onEdit( 'top', value ) }
						resyncKey={ rect }
					/>
				</Stack>
				<Stack
					className="media-editor-crop-advanced-panel__row"
					direction="row"
					gap="sm"
					align="flex-start"
				>
					<CropInput
						label={ __( 'Width' ) }
						value={ rect.width }
						range={ ranges.width }
						disabled={ disabled || ! ranges.width.isEditable }
						commitOnChange={ false }
						onPreview={ ( value ) => onPreview( 'width', value ) }
						onCommit={ ( value ) => onEdit( 'width', value ) }
						resyncKey={ rect }
					/>
					<CropInput
						label={ __( 'Height' ) }
						value={ rect.height }
						range={ ranges.height }
						disabled={ disabled || ! ranges.height.isEditable }
						commitOnChange={ false }
						onPreview={ ( value ) => onPreview( 'height', value ) }
						onCommit={ ( value ) => onEdit( 'height', value ) }
						resyncKey={ rect }
					/>
				</Stack>
			</Stack>
		</PanelBody>
	);
}
