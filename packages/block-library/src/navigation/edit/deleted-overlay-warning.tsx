import { Notice as WCNotice, Button as WCButton } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { createInterpolateElement } from '@wordpress/element';
import type { DeletedOverlayWarningProps } from '../types';

/**
 * Warning displayed when a selected overlay template part has been deleted.
 *
 * @param props            Component props.
 * @param props.onClear    Callback to clear the overlay selection.
 * @param props.onCreate   Callback to create a new overlay.
 * @param props.isCreating Whether a new overlay is being created.
 * @return The deleted overlay warning component.
 */
function DeletedOverlayWarning( {
	onClear,
	onCreate,
	isCreating = false,
}: DeletedOverlayWarningProps ) {
	const message = createInterpolateElement(
		__(
			'The selected overlay template part is missing or has been deleted. <clearButton>Reset to default overlay</clearButton> or <createButton>create a new overlay</createButton>.'
		),
		{
			clearButton: (
				<WCButton
					__next40pxDefaultSize
					onClick={ onClear }
					variant="link"
					disabled={ isCreating }
					accessibleWhenDisabled
				/>
			),
			createButton: (
				<WCButton
					__next40pxDefaultSize
					onClick={ onCreate }
					variant="link"
					disabled={ isCreating }
					accessibleWhenDisabled
					isBusy={ isCreating }
				/>
			),
		}
	);

	return (
		<WCNotice
			status="warning"
			isDismissible={ false }
			className="wp-block-navigation__deleted-overlay-warning"
		>
			{ message }
		</WCNotice>
	);
}

export default DeletedOverlayWarning;
