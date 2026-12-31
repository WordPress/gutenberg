import { Button as WCButton } from '@wordpress/components';
import { __, isRTL } from '@wordpress/i18n';
import { chevronLeftSmall, chevronRightSmall } from '@wordpress/icons';
import { useInstanceId, useFocusOnMount } from '@wordpress/compose';
import { VisuallyHidden } from '@wordpress/ui';
import type { MouseEvent } from 'react';
import type { BackButtonProps, DialogWrapperProps } from '../types';

/**
 * Shared BackButton component for consistent navigation across LinkUI sub-components.
 *
 * @param props           Component props.
 * @param props.className CSS class name for the button.
 * @param props.onBack    Callback when user wants to go back.
 */
function BackButton( { className, onBack }: BackButtonProps ) {
	return (
		<WCButton
			className={ className }
			icon={ isRTL() ? chevronRightSmall : chevronLeftSmall }
			onClick={ ( e: MouseEvent< HTMLButtonElement > ) => {
				e.preventDefault();
				onBack();
			} }
			size="small"
		>
			{ __( 'Back' ) }
		</WCButton>
	);
}

/**
 * Shared DialogWrapper component for consistent dialog structure across LinkUI sub-components.
 *
 * @param props             Component props.
 * @param props.className   CSS class name for the dialog container.
 * @param props.title       Dialog title for accessibility.
 * @param props.description Dialog description for accessibility.
 * @param props.onBack      Callback when user wants to go back.
 * @param props.children    Child components to render inside the dialog.
 */
function DialogWrapper( {
	className,
	title,
	description,
	onBack,
	children,
}: DialogWrapperProps ) {
	const dialogTitleId = useInstanceId(
		DialogWrapper,
		'link-ui-dialog-title'
	);
	const dialogDescriptionId = useInstanceId(
		DialogWrapper,
		'link-ui-dialog-description'
	);
	const focusOnMountRef = useFocusOnMount( 'firstElement' );
	const backButtonClassName = `${ className }__back`;

	return (
		<div
			className={ className }
			role="dialog"
			aria-labelledby={ dialogTitleId }
			aria-describedby={ dialogDescriptionId }
			ref={ focusOnMountRef }
		>
			<VisuallyHidden>
				<h2 id={ dialogTitleId }>{ title }</h2>
				<p id={ dialogDescriptionId }>{ description }</p>
			</VisuallyHidden>

			<BackButton className={ backButtonClassName } onBack={ onBack } />

			{ children }
		</div>
	);
}

export default DialogWrapper;
