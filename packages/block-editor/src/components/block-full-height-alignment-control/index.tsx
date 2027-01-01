import { __ } from '@wordpress/i18n';
import { ToolbarButton } from '@wordpress/components';
import { fullHeight } from '@wordpress/icons';
import { useShowIconLabels } from '../use-show-icon-labels';
import type { BlockFullHeightAlignmentControlProps } from './types';

function BlockFullHeightAlignmentControl( {
	isActive,
	label = __( 'Full height' ),
	onToggle,
	isDisabled,
}: BlockFullHeightAlignmentControlProps ) {
	const showIconLabels = useShowIconLabels();
	return (
		<ToolbarButton
			isActive={ isActive }
			icon={ fullHeight }
			label={ label }
			showTooltip={ ! showIconLabels }
			onClick={ () => onToggle( ! isActive ) }
			disabled={ isDisabled }
		/>
	);
}

export default BlockFullHeightAlignmentControl;
