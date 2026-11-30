import type { LabelPosition } from '../../../../types';
import { cx } from '../../../../utils/class-names';

function getLabelClassName(
	labelPosition: LabelPosition,
	showError?: boolean
) {
	return cx(
		'dataforms-layouts-panel__field-label',
		`dataforms-layouts-panel__field-label--label-position-${ labelPosition }`,
		{ 'has-error': showError }
	);
}

export default getLabelClassName;
