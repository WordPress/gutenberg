import type { Block } from '@wordpress/blocks';
import {
	hasBlockSupport,
	isReusableBlock,
	createBlock,
	serialize,
	getBlockType,
} from '@wordpress/blocks';
import {
	privateApis as blockEditorPrivateApis,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { useCallback } from '@wordpress/element';
import { symbol } from '@wordpress/icons';
import { useSelect, useDispatch } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { store as patternsStore } from '../store';
import CreatePatternModal from './create-pattern-modal';
import { unlock } from '../lock-unlock';
import { PATTERN_SYNC_TYPES } from '../constants';
import type {
	CreatePatternResult,
	PatternConvertMenuItemProps,
	PatternConvertModalProps,
} from './types';

const { BlockSettingsMenuItem } = unlock( blockEditorPrivateApis );

/**
 * Menu item that opens the modal to convert block(s) to a pattern block.
 *
 * @return The menu item or null.
 */
export function PatternConvertMenuItem( {
	clientIds,
	rootClientId,
	onClick,
}: PatternConvertMenuItemProps ) {
	const canConvert = useSelect(
		( select ) => {
			const { canUser } = select( coreStore );
			const {
				getBlocksByClientId,
				canInsertBlockType,
				getBlockRootClientId,
			} = select( blockEditorStore );

			const rootId =
				rootClientId ||
				( clientIds.length > 0
					? getBlockRootClientId( clientIds[ 0 ] )
					: undefined );

			const blocks = getBlocksByClientId( clientIds ) ?? [];

			// Check if the block has reusable support defined.
			const hasReusableBlockSupport = ( blockName: string ) => {
				const blockType = getBlockType( blockName );
				const hasParent = blockType && 'parent' in blockType;

				// If the block has a parent, check with false as default, otherwise with true.
				return hasBlockSupport( blockName, 'reusable', ! hasParent );
			};

			const isSyncedPattern =
				blocks.length === 1 &&
				blocks[ 0 ] &&
				isReusableBlock( blocks[ 0 ] ) &&
				!! select( coreStore ).getEntityRecord(
					'postType',
					'wp_block',
					// A pattern block's `ref` is its `wp_block` post ID.
					blocks[ 0 ].attributes.ref as number
				);

			const isUnsyncedPattern =
				blocks.length === 1 &&
				blocks?.[ 0 ]?.attributes?.metadata?.patternName;

			const _canConvert =
				// Hide when this is already a pattern.
				! isUnsyncedPattern &&
				! isSyncedPattern &&
				// Hide when patterns are disabled.
				canInsertBlockType( 'core/block', rootId ) &&
				blocks.every(
					( block ) =>
						// Guard against the case where a regular block has *just* been converted.
						!! block &&
						// Hide on invalid blocks.
						block.isValid &&
						// Hide when block doesn't support being made into a pattern.
						hasReusableBlockSupport( block.name )
				) &&
				// Hide when current doesn't have permission to do that.
				// Blocks refers to the wp_block post type, this checks the ability to create a post of that type.
				!! canUser( 'create', {
					kind: 'postType',
					name: 'wp_block',
				} );

			return _canConvert;
		},
		[ clientIds, rootClientId ]
	);

	if ( ! canConvert ) {
		return null;
	}

	return (
		<BlockSettingsMenuItem
			icon={ symbol }
			onClick={ onClick }
			aria-haspopup="dialog"
		>
			{ __( 'Create pattern' ) }
		</BlockSettingsMenuItem>
	);
}

/**
 * The modal that creates a pattern from the blocks, and converts them to it.
 *
 * @return The modal.
 */
export default function PatternConvertModal( {
	clientIds,
	onClose,
}: PatternConvertModalProps ) {
	const { createSuccessNotice } = useDispatch( noticesStore );
	const { replaceBlocks, updateBlockAttributes } =
		useDispatch( blockEditorStore );
	const { setEditingPattern } = unlock( useDispatch( patternsStore ) );
	const { getBlockAttributes, getBlocksByClientId } =
		useSelect( blockEditorStore );
	const getContent = useCallback(
		// Only reachable once `PatternConvertMenuItem` found every block.
		() => serialize( getBlocksByClientId( clientIds ) as Array< Block > ),
		[ getBlocksByClientId, clientIds ]
	);

	const handleSuccess = ( { pattern }: CreatePatternResult ) => {
		if ( pattern.wp_pattern_sync_status === PATTERN_SYNC_TYPES.unsynced ) {
			if ( clientIds?.length === 1 ) {
				const existingAttributes = getBlockAttributes( clientIds[ 0 ] );
				updateBlockAttributes( clientIds[ 0 ], {
					metadata: {
						...( existingAttributes?.metadata
							? existingAttributes.metadata
							: {} ),
						patternName: `core/block/${ pattern.id }`,
						name: pattern.title.raw,
					},
				} );
			}
		} else {
			const newBlock = createBlock( 'core/block', {
				ref: pattern.id,
			} );

			replaceBlocks( clientIds, newBlock );
			setEditingPattern( newBlock.clientId, true );
		}

		createSuccessNotice(
			pattern.wp_pattern_sync_status === PATTERN_SYNC_TYPES.unsynced
				? sprintf(
						// translators: %s: the name the user has given to the pattern.
						__( 'Unsynced pattern created: %s' ),
						pattern.title.raw
					)
				: sprintf(
						// translators: %s: the name the user has given to the pattern.
						__( 'Synced pattern created: %s' ),
						pattern.title.raw
					),
			{
				type: 'snackbar',
				id: 'convert-to-pattern-success',
			}
		);
		onClose();
	};

	return (
		<CreatePatternModal
			content={ getContent }
			onSuccess={ handleSuccess }
			onError={ onClose }
			onClose={ onClose }
		/>
	);
}
