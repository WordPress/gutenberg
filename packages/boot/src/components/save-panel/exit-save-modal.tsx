import { Modal } from '@wordpress/components';
import {
	privateApis as coreDataPrivateApis,
	type CoreDataPrivateApis,
} from '@wordpress/core-data';
import { __ } from '@wordpress/i18n';
import { unlock } from '../../lock-unlock';
import styles from './style.module.scss';

const { EntitiesSavedStatesExtensible, useEntitiesSavedStatesIsDirty } =
	unlock( coreDataPrivateApis );

type PendingExit = NonNullable<
	ReturnType<
		CoreDataPrivateApis[ 'useExitWithUnsavedChanges' ]
	>[ 'pendingExit' ]
>;

/**
 * The Review changes modal for a user leaving with unsaved changes: saving
 * continues to the link they followed.
 *
 * @param props             The component props.
 * @param props.pendingExit The exit from `useExitWithUnsavedChanges`.
 *
 * @return The modal.
 */
export default function ExitSaveModal( {
	pendingExit,
}: {
	pendingExit: PendingExit;
} ) {
	const isDirtyProps = useEntitiesSavedStatesIsDirty();
	return (
		<Modal
			className={ styles.modal }
			onRequestClose={ pendingExit.cancel }
			title={ __( 'Review changes' ) }
			size="small"
		>
			<EntitiesSavedStatesExtensible
				{ ...isDirtyProps }
				close={ pendingExit.cancel }
				onSave={ pendingExit.exit }
				secondaryAction={ {
					label: __( 'Leave without saving' ),
					onClick: pendingExit.exitWithoutSaving,
				} }
				variant="inline"
			/>
		</Modal>
	);
}
