import { Button as WCButton, Modal } from '@wordpress/components';
import { InputControl, Stack } from '@wordpress/ui';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import type { FormEvent } from 'react';
import type { NavigationMenuRenameModalProps } from '../types';

export default function NavigationMenuRenameModal( {
	menuTitle,
	onClose,
	onSave,
}: NavigationMenuRenameModalProps ) {
	const [ editedMenuTitle, setEditedMenuTitle ] = useState( menuTitle );

	const isEditedMenuTitleValid =
		editedMenuTitle !== menuTitle && editedMenuTitle.trim().length > 0;

	const onSubmit = ( event: FormEvent< HTMLFormElement > ) => {
		event.preventDefault();
		if ( ! isEditedMenuTitleValid ) {
			return;
		}
		onSave( editedMenuTitle );
		// Closing at once prevents saving the same title twice.
		onClose();
	};

	return (
		<Modal
			title={ __( 'Rename menu' ) }
			onRequestClose={ onClose }
			focusOnMount="firstContentElement"
			size="small"
		>
			<form onSubmit={ onSubmit }>
				<Stack direction="column" gap="md">
					<InputControl
						value={ editedMenuTitle }
						onValueChange={ setEditedMenuTitle }
						label={ __( 'Name' ) }
					/>
					<Stack direction="row" gap="md" justify="flex-end">
						<WCButton
							__next40pxDefaultSize
							variant="tertiary"
							onClick={ onClose }
						>
							{ __( 'Cancel' ) }
						</WCButton>
						<WCButton
							__next40pxDefaultSize
							accessibleWhenDisabled
							disabled={ ! isEditedMenuTitleValid }
							variant="primary"
							type="submit"
						>
							{ __( 'Save' ) }
						</WCButton>
					</Stack>
				</Stack>
			</form>
		</Modal>
	);
}
