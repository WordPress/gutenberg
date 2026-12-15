import {
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
	Button as WCButton,
	TextControl,
	Modal,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import type { MouseEvent } from 'react';
import type { RenameModalProps } from './types';

const notEmptyString = ( testString: string ) => testString?.trim()?.length > 0;

export default function RenameModal( {
	menuTitle,
	onClose,
	onSave,
}: RenameModalProps ) {
	const [ editedMenuTitle, setEditedMenuTitle ] = useState( menuTitle );

	const titleHasChanged = editedMenuTitle !== menuTitle;

	const isEditedMenuTitleValid =
		titleHasChanged && notEmptyString( editedMenuTitle );

	return (
		<Modal
			title={ __( 'Rename' ) }
			onRequestClose={ onClose }
			focusOnMount="firstContentElement"
			size="small"
		>
			<form className="sidebar-navigation__rename-modal-form">
				<VStack spacing="3">
					<TextControl
						value={ editedMenuTitle }
						placeholder={
							( globalThis as any )
								.__experimentalNavigationMenuEditing
								? __( 'Menu name' )
								: __( 'Navigation title' )
						}
						onChange={ setEditedMenuTitle }
						label={ __( 'Name' ) }
					/>
					<HStack justify="right">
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
							onClick={ (
								e: MouseEvent< HTMLButtonElement >
							) => {
								e.preventDefault();

								if ( ! isEditedMenuTitleValid ) {
									return;
								}
								onSave( { title: editedMenuTitle } );

								// Immediate close avoids ability to hit save multiple times.
								onClose();
							} }
						>
							{ __( 'Save' ) }
						</WCButton>
					</HStack>
				</VStack>
			</form>
		</Modal>
	);
}
