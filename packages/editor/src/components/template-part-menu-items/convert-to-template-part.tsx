import { useDispatch, useSelect } from '@wordpress/data';
import {
	privateApis as blockEditorPrivateApis,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { createBlock } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { symbolFilled } from '@wordpress/icons';
import { store as coreStore } from '@wordpress/core-data';
import { privateApis as patternsPrivateApis } from '@wordpress/patterns';
import { unlock } from '../../lock-unlock';

const { BlockSettingsMenuItem } = unlock( blockEditorPrivateApis );
const { CreateTemplatePartModal } = unlock( patternsPrivateApis );

/**
 * The menu item that opens the modal to convert the blocks to a template part.
 *
 * @param props
 * @param props.clientIds Client IDs of the blocks.
 * @param props.onClick   Opens the modal.
 */
export function ConvertToTemplatePartMenuItem( {
	clientIds,
	onClick,
}: {
	clientIds: string[];
	onClick: () => void;
} ) {
	const clientId = clientIds?.[ 0 ];
	const { isBlockBasedTheme, canCreate } = useSelect(
		( select ) => {
			const { getBlockRootClientId, canInsertBlockType } =
				select( blockEditorStore );

			const rootClientId = clientId
				? getBlockRootClientId( clientId )
				: undefined;

			return {
				isBlockBasedTheme:
					select( coreStore ).getCurrentTheme()?.is_block_theme,
				canCreate: canInsertBlockType(
					'core/template-part',
					rootClientId
				),
			};
		},
		[ clientId ]
	);

	if ( ! isBlockBasedTheme || ! canCreate ) {
		return null;
	}

	return (
		<BlockSettingsMenuItem
			icon={ symbolFilled }
			onClick={ onClick }
			aria-haspopup="dialog"
		>
			{ __( 'Create template part' ) }
		</BlockSettingsMenuItem>
	);
}

/**
 * The modal that creates a template part from the blocks, and converts them to
 * it.
 *
 * @param props
 * @param props.clientIds Client IDs of the blocks.
 * @param props.onClose   Closes the modal.
 */
export default function ConvertToTemplatePartModal( {
	clientIds,
	onClose,
}: {
	clientIds: string[];
	onClose: () => void;
} ) {
	const blocks = useSelect(
		( select ) =>
			select( blockEditorStore ).getBlocksByClientId( clientIds ),
		[ clientIds ]
	);
	const { replaceBlocks } = useDispatch( blockEditorStore );
	const { createSuccessNotice } = useDispatch( noticesStore );

	const onConvert = async ( templatePart: {
		slug: string;
		theme: string;
	} ) => {
		replaceBlocks(
			clientIds,
			createBlock( 'core/template-part', {
				slug: templatePart.slug,
				theme: templatePart.theme,
			} )
		);
		createSuccessNotice( __( 'Template part created.' ), {
			type: 'snackbar',
		} );
		onClose();
	};

	return (
		<CreateTemplatePartModal
			closeModal={ onClose }
			blocks={ blocks }
			onCreate={ onConvert }
		/>
	);
}
