import clsx from 'clsx';
import { __experimentalGetElementClassName } from '@wordpress/block-editor';
import { useInstanceId } from '@wordpress/compose';
import { store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { __, isRTL } from '@wordpress/i18n';

/**
 * A read-only preview of the login form that logged-out visitors see.
 *
 * Mirrors the markup and class names of `wp_login_form()`, so theme styles
 * for the form apply in the editor too.
 *
 * @return The login form preview.
 */
export default function LoginFormPreview() {
	const instanceId = useInstanceId( LoginFormPreview );
	const isBlockTheme = useSelect(
		( select ) => !! select( coreStore ).getCurrentTheme()?.is_block_theme,
		[]
	);

	// `wp_login_form()` keeps these fields left-to-right in RTL languages.
	const inputStyle = isRTL() ? { direction: 'ltr' as const } : undefined;

	return (
		<form
			name="loginform"
			noValidate
			onSubmit={ ( event ) => event.preventDefault() }
		>
			<p className="login-username">
				<label htmlFor={ `user_login-${ instanceId }` }>
					{ __( 'Username or Email Address' ) }
				</label>{ ' ' }
				<input
					type="text"
					id={ `user_login-${ instanceId }` }
					className="input"
					size={ 20 }
					style={ inputStyle }
					readOnly
				/>
			</p>
			<p className="login-password">
				<label htmlFor={ `user_pass-${ instanceId }` }>
					{ __( 'Password' ) }
				</label>{ ' ' }
				<input
					type="password"
					id={ `user_pass-${ instanceId }` }
					className="input"
					size={ 20 }
					style={ inputStyle }
					readOnly
				/>
			</p>
			<p className="login-remember">
				<label htmlFor={ `rememberme-${ instanceId }` }>
					<input
						type="checkbox"
						id={ `rememberme-${ instanceId }` }
						checked={ false }
						readOnly
					/>{ ' ' }
					{ __( 'Remember Me' ) }
				</label>
			</p>
			<p className="login-submit">
				<input
					type="submit"
					className={ clsx( 'button button-primary', {
						'wp-block-button__link': isBlockTheme,
						[ __experimentalGetElementClassName( 'button' ) ]:
							isBlockTheme,
					} ) }
					value={ __( 'Log In' ) }
					aria-disabled="true"
				/>
			</p>
		</form>
	);
}
