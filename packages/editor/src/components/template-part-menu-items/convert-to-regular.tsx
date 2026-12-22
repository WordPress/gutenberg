import { useSelect, useDispatch } from '@wordpress/data';
import {
	privateApis as blockEditorPrivateApis,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { store as coreStore } from '@wordpress/core-data';
import { __experimentalConfirmDialog as ConfirmDialog } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { decodeEntities } from '@wordpress/html-entities';
import { unlock } from '../../lock-unlock';

const { BlockSettingsMenuItem } = unlock( blockEditorPrivateApis );

/**
 * The menu item that opens the dialog to detach a template part.
 *
 * @param props
 * @param props.clientId Client ID of the template part block.
 * @param props.onClick  Opens the dialog.
 */
export function ConvertToRegularBlocksMenuItem( {
	clientId,
	onClick,
}: {
	clientId: string;
	onClick: () => void;
} ) {
	const canRemove = useSelect(
		( select ) => select( blockEditorStore ).canRemoveBlock( clientId ),
		[ clientId ]
	);

	if ( ! canRemove ) {
		return null;
	}

	return (
		<BlockSettingsMenuItem onClick={ onClick } aria-haspopup="dialog">
			{ __( 'Detach' ) }
		</BlockSettingsMenuItem>
	);
}

/**
 * The dialog that confirms detaching a template part, and replaces it with its
 * blocks.
 *
 * @param props
 * @param props.clientId Client ID of the template part block.
 * @param props.onClose  Closes the dialog.
 */
export default function ConvertToRegularBlocksDialog( {
	clientId,
	onClose,
}: {
	clientId: string;
	onClose: () => void;
} ) {
	const { getBlocks } = useSelect( blockEditorStore );
	const { replaceBlocks } = useDispatch( blockEditorStore );

	const templatePartTitle = useSelect(
		( select ) => {
			const { getBlock } = select( blockEditorStore );
			const { getEntityRecord, getCurrentTheme } = select( coreStore );

			const block = getBlock( clientId );
			const { slug, theme } = ( block?.attributes ?? {} ) as {
				slug?: string;
				theme?: string;
			};
			const themeSlug = theme || getCurrentTheme()?.stylesheet;
			const templatePartId =
				themeSlug && slug ? `${ themeSlug }//${ slug }` : null;
			const entity = templatePartId
				? ( getEntityRecord(
						'postType',
						'wp_template_part',
						templatePartId
					) as { title?: { rendered?: string } } | undefined )
				: null;

			return entity?.title?.rendered
				? decodeEntities( entity.title.rendered )
				: null;
		},
		[ clientId ]
	);

	const title = templatePartTitle
		? sprintf(
				/* translators: %s: template part title, e.g. "Header" */
				__( 'Detach %s?' ),
				templatePartTitle
			)
		: __( 'Detach template part?' );

	const message = templatePartTitle
		? sprintf(
				/* translators: %s: template part title, e.g. "Header" */
				__(
					'The blocks will be separated from the original template part and will be fully editable. Future changes to the %s template part will not apply here.'
				),
				templatePartTitle
			)
		: __(
				'The blocks will be separated from the original template part and will be fully editable. Future changes to the template part will not apply here.'
			);

	return (
		<ConfirmDialog
			isOpen
			onConfirm={ () => {
				replaceBlocks( clientId, getBlocks( clientId ) );
				onClose();
			} }
			onCancel={ onClose }
			confirmButtonText={ __( 'Detach' ) }
			size="medium"
			title={ title }
			__experimentalHideHeader={ false }
		>
			{ message }
		</ConfirmDialog>
	);
}
