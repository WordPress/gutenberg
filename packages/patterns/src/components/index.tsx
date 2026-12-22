import { BlockSettingsMenuControls } from '@wordpress/block-editor';
import { useState } from '@wordpress/element';
import PatternConvertModal, {
	PatternConvertMenuItem,
} from './pattern-convert-button';
import PatternDetachDialog, {
	PatternManageMenuItems,
} from './patterns-manage-button';
import type { PatternsMenuItemsProps } from './types';

export default function PatternsMenuItems( {
	rootClientId,
}: PatternsMenuItemsProps ) {
	const [ dialog, setDialog ] = useState< {
		name: 'convert' | 'detach';
		clientIds: string[];
	} | null >( null );
	const closeDialog = () => setDialog( null );

	return (
		<>
			<BlockSettingsMenuControls>
				{ ( { selectedClientIds, onClose } ) => {
					const openDialog = ( name: 'convert' | 'detach' ) => {
						onClose?.();
						setDialog( { name, clientIds: selectedClientIds } );
					};

					return (
						<>
							<PatternConvertMenuItem
								clientIds={ selectedClientIds }
								rootClientId={ rootClientId }
								onClick={ () => openDialog( 'convert' ) }
							/>
							{ selectedClientIds.length === 1 && (
								<PatternManageMenuItems
									clientId={ selectedClientIds[ 0 ] }
									onDetach={ () => openDialog( 'detach' ) }
								/>
							) }
						</>
					);
				} }
			</BlockSettingsMenuControls>
			{ dialog?.name === 'convert' && (
				<PatternConvertModal
					clientIds={ dialog.clientIds }
					onClose={ closeDialog }
				/>
			) }
			{ dialog?.name === 'detach' && (
				<PatternDetachDialog
					clientId={ dialog.clientIds[ 0 ] }
					onClose={ closeDialog }
				/>
			) }
		</>
	);
}
