import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import clsx from 'clsx';
import { CheckboxControl, InputControl, Stack } from '@wordpress/ui';
import type { DataFormControlProps } from '@wordpress/dataviews';
import type { PostWithPassword } from './types';
import styles from './style.module.css';

/*
 * The password control, laid out with `Stack` and built from `CheckboxControl` and `InputControl` of
 * `@wordpress/ui`.
 */
export default function PasswordEdit( {
	data,
	onChange,
	field,
}: DataFormControlProps< PostWithPassword > ) {
	const [ showPassword, setShowPassword ] = useState(
		!! field.getValue( { item: data } )
	);

	const handleTogglePassword = ( value: boolean ) => {
		setShowPassword( value );
		if ( ! value ) {
			onChange( field.setValue( { item: data, value: '' } ) );
		}
	};

	return (
		<Stack
			render={ <fieldset /> }
			direction="column"
			gap="lg"
			// The editors style the control by this class name.
			className={ clsx( 'fields-controls__password', styles.password ) }
		>
			<CheckboxControl
				label={ __( 'Password protected' ) }
				description={ __(
					'Only visible to those who know the password'
				) }
				checked={ showPassword }
				onCheckedChange={ handleTogglePassword }
			/>
			{ showPassword && (
				<InputControl
					label={ __( 'Password' ) }
					onValueChange={ ( value ) =>
						onChange( field.setValue( { item: data, value } ) )
					}
					value={ field.getValue( { item: data } ) || '' }
					placeholder={ __( 'Use a secure password' ) }
					type="text"
					maxLength={ 255 }
				/>
			) }
		</Stack>
	);
}
