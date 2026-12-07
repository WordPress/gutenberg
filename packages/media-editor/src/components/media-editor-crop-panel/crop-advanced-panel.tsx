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
	aspectRatio?: number;
	freeformCrop: boolean;
	onPlacementControlInteraction?: () => void;
	disabled?: boolean;
}

const DEGREE_SUFFIX = <InputControlSuffixWrapper>°</InputControlSuffixWrapper>;

export default function CropAdvancedPanel( {
	aspectRatio,
	freeformCrop,
	onPlacementControlInteraction,
	disabled = false,
}: CropAdvancedPanelProps ) {
	const controls = useAdvancedCropControls( {
		aspectRatio,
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
		onEditEnd,
		onSessionStart,
		onSessionEnd,
		canMoveCropRect,
	} = controls;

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
					onCommitEnd={ fineRotation.onEditEnd }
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
						aria-label={ __( 'Crop horizontal position' ) }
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
						onCommitEnd={ onEditEnd }
					/>
					<CropInput
						label={ __( 'Y' ) }
						aria-label={ __( 'Crop vertical position' ) }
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
						onCommitEnd={ onEditEnd }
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
						onCommitEnd={ onEditEnd }
					/>
					<CropInput
						label={ __( 'Height' ) }
						value={ rect.height }
						range={ ranges.height }
						disabled={ disabled || ! ranges.height.isEditable }
						commitOnChange={ false }
						onPreview={ ( value ) => onPreview( 'height', value ) }
						onCommit={ ( value ) => onEdit( 'height', value ) }
						onCommitEnd={ onEditEnd }
					/>
				</Stack>
			</Stack>
		</PanelBody>
	);
}
