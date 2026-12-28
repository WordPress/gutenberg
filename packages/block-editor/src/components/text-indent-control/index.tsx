import {
	__experimentalUnitControl as UnitControl,
	__experimentalUseCustomUnits as useCustomUnits,
	__experimentalView as View,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useSettings } from '../../components/use-settings';
import type { TextIndentControlProps } from './types';

/**
 * Control for line text indent.
 *
 * @param props                      Component props.
 * @param props.value                Currently selected text indent.
 * @param props.onChange             Handles change in text indent selection.
 * @param props.__unstableInputWidth Input width to pass through to inner UnitControl. Should be a valid CSS value.
 * @param props.hasBottomMargin      Whether to add bottom margin below the control.
 * @param props.help                 Help text to display below the control.
 * @param props.className            Class name to add to the inner UnitControl.
 * @param props.placeholder          Placeholder for the inner UnitControl.
 *
 * @return Text indent control.
 */
export default function TextIndentControl( {
	value,
	onChange,
	__unstableInputWidth = '60px',
	hasBottomMargin = false,
	help,
	className,
	placeholder,
	...otherProps
}: TextIndentControlProps ) {
	const [ availableUnits ] = useSettings( 'spacing.units' );
	const units = useCustomUnits( {
		// The setting lists unit strings.
		availableUnits: ( availableUnits as string[] | undefined ) || [
			'px',
			'em',
			'rem',
			'ch',
			'%',
			'vw',
			'vh',
		],
		defaultValues: { px: 16, em: 2, rem: 2, ch: 2 },
	} );

	const control = (
		<UnitControl
			{ ...otherProps }
			label={ __( 'Line indent' ) }
			value={ value }
			__unstableInputWidth={ __unstableInputWidth }
			units={ units }
			min={ 0 }
			onChange={ onChange }
			help={ help }
			className={ className }
			placeholder={ placeholder }
		/>
	);

	if ( hasBottomMargin ) {
		return <View style={ { marginBottom: 12 } }>{ control }</View>;
	}

	return control;
}
