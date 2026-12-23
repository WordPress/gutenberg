import { __ } from '@wordpress/i18n';
import { useContext } from '@wordpress/element';
import { lock, unlock } from '@wordpress/icons';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import useBlockLock from './use-block-lock';
import type { BlockLockControlProps } from './types';
import { OpenDialogContext } from '../block-settings-menu/open-dialog-context';

export default function BlockLockMenuItem( {
	clientId,
}: BlockLockControlProps ) {
	const openDialog = useContext( OpenDialogContext );
	const { canLock, isLocked } = useBlockLock( clientId );

	if ( ! canLock ) {
		return null;
	}

	return (
		<Menu.Item
			prefix={ <Menu.PrefixIcon icon={ isLocked ? unlock : lock } /> }
			onClick={ () => openDialog( 'lock', clientId ) }
			aria-haspopup="dialog"
		>
			<Menu.ItemLabel>
				{ isLocked ? __( 'Unlock' ) : __( 'Lock' ) }
			</Menu.ItemLabel>
		</Menu.Item>
	);
}
