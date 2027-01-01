import { ToolbarButton } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { rotateRight as rotateRightIcon } from '@wordpress/icons';
import { useImageEditingContext } from './context';
import { useShowIconLabels } from '../use-show-icon-labels';

export default function RotationButton() {
	const { isInProgress, rotateClockwise } = useImageEditingContext();
	const showIconLabels = useShowIconLabels();
	return (
		<ToolbarButton
			icon={ rotateRightIcon }
			label={ __( 'Rotate' ) }
			showTooltip={ ! showIconLabels }
			onClick={ rotateClockwise }
			disabled={ isInProgress }
		/>
	);
}
