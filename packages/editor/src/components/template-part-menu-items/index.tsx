import { useSelect } from '@wordpress/data';
import {
	BlockSettingsMenuControls,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { useState } from '@wordpress/element';
import ConvertToRegularBlocksDialog, {
	ConvertToRegularBlocksMenuItem,
} from './convert-to-regular';
import ConvertToTemplatePartModal, {
	ConvertToTemplatePartMenuItem,
} from './convert-to-template-part';

export default function TemplatePartMenuItems() {
	const [ dialog, setDialog ] = useState< {
		name: 'convert' | 'detach';
		clientIds: string[];
	} | null >( null );
	const closeDialog = () => setDialog( null );

	return (
		<>
			<BlockSettingsMenuControls>
				{ ( { selectedClientIds, onClose } ) => (
					<TemplatePartConverterMenuItem
						clientIds={ selectedClientIds }
						openDialog={ ( name ) => {
							onClose?.();
							setDialog( { name, clientIds: selectedClientIds } );
						} }
					/>
				) }
			</BlockSettingsMenuControls>
			{ dialog?.name === 'detach' && (
				<ConvertToRegularBlocksDialog
					clientId={ dialog.clientIds[ 0 ] }
					onClose={ closeDialog }
				/>
			) }
			{ dialog?.name === 'convert' && (
				<ConvertToTemplatePartModal
					clientIds={ dialog.clientIds }
					onClose={ closeDialog }
				/>
			) }
		</>
	);
}

function TemplatePartConverterMenuItem( {
	clientIds,
	openDialog,
}: {
	clientIds: string[];
	openDialog: ( name: 'convert' | 'detach' ) => void;
} ) {
	const isTemplatePart = useSelect(
		( select ) =>
			clientIds.length === 1 &&
			select( blockEditorStore ).getBlockName( clientIds[ 0 ] ) ===
				'core/template-part',
		[ clientIds ]
	);

	// Allow converting a single template part to standard blocks.
	if ( isTemplatePart ) {
		return (
			<ConvertToRegularBlocksMenuItem
				clientId={ clientIds[ 0 ] }
				onClick={ () => openDialog( 'detach' ) }
			/>
		);
	}
	return (
		<ConvertToTemplatePartMenuItem
			clientIds={ clientIds }
			onClick={ () => openDialog( 'convert' ) }
		/>
	);
}
