import { Warning } from '@wordpress/block-editor';
import { Button as WCButton, Notice as WCNotice } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useState, createInterpolateElement } from '@wordpress/element';
import type { DeletedNavigationWarningProps } from '../types';

function DeletedNavigationWarning( {
	onCreateNew,
	canCreate = false,
	isNotice = false,
}: DeletedNavigationWarningProps ) {
	const [ isButtonDisabled, setIsButtonDisabled ] = useState( false );

	const handleButtonClick = () => {
		setIsButtonDisabled( true );
		onCreateNew();
	};

	const message = canCreate
		? createInterpolateElement(
				__(
					'Navigation Menu has been deleted or is unavailable. <button>Create a new Menu?</button>'
				),
				{
					button: (
						<WCButton
							__next40pxDefaultSize
							onClick={ handleButtonClick }
							variant="link"
							disabled={ isButtonDisabled }
							accessibleWhenDisabled
						/>
					),
				}
			)
		: __( 'Navigation Menu has been deleted or is unavailable.' );

	return isNotice ? (
		<WCNotice status="warning" isDismissible={ false }>
			{ message }
		</WCNotice>
	) : (
		<Warning>{ message }</Warning>
	);
}

export default DeletedNavigationWarning;
