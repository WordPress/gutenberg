import { __experimentalConfirmDialog as ConfirmDialog } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import type { DeleteConfirmDialogProps } from './types';

export default function DeleteConfirmDialog( {
	onClose,
	onConfirm,
}: DeleteConfirmDialogProps ) {
	return (
		<ConfirmDialog
			isOpen
			onConfirm={ () => {
				onConfirm();

				// Immediate close avoids ability to hit delete multiple times.
				onClose();
			} }
			onCancel={ onClose }
			confirmButtonText={ __( 'Delete' ) }
			size="medium"
		>
			{ ( globalThis as any ).__experimentalNavigationMenuEditing
				? __( 'Are you sure you want to delete this menu?' )
				: __(
						'Are you sure you want to delete this Navigation Menu?'
					) }
		</ConfirmDialog>
	);
}
