import { Modal } from '@wordpress/components';
import { privateApis as coreDataPrivateApis } from '@wordpress/core-data';
import { __ } from '@wordpress/i18n';
import { unlock } from '../../lock-unlock';
import styles from './style.module.scss';

const { EntitiesSavedStates } = unlock( coreDataPrivateApis );

/**
 * The panel that lists what was changed, to choose what to save.
 *
 * @param props         Component props.
 * @param props.onClose Closes the panel.
 */
export default function SavePanelModal( { onClose }: { onClose: () => void } ) {
	return (
		<Modal
			className={ styles.modal }
			onRequestClose={ onClose }
			title={ __( 'Review changes' ) }
			size="small"
		>
			<EntitiesSavedStates close={ onClose } variant="inline" />
		</Modal>
	);
}
