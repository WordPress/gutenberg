import { __, sprintf } from '@wordpress/i18n';
import {
	findTransform,
	getBlockTransforms,
	hasBlockSupport,
	store as blocksStore,
	switchToBlockType,
	isTemplatePart,
} from '@wordpress/blocks';
import { useSelect, useDispatch } from '@wordpress/data';
import { useCommandLoader } from '@wordpress/commands';
import {
	copy,
	trash as remove,
	plus as add,
	group,
	ungroup,
	seen,
	unseen,
	blockDefault as blockDefaultIcon,
} from '@wordpress/icons';
import type { ReactElement } from 'react';
import type {
	Block,
	BlockBlockTransform,
	NormalizedBlockTransform,
} from '@wordpress/blocks';
import { store as blockEditorStore } from '../../store';
import { groupBlocks } from '../../utils/group-blocks';
import { unlock } from '../../lock-unlock';
import type { TransformCommandItem, TransformCommandsSelection } from './types';

function isWildcardBlockTransform( transform: BlockBlockTransform ): boolean {
	return (
		Array.isArray( transform.blocks ) && transform.blocks.includes( '*' )
	);
}

function matchesTransformSource(
	transform: BlockBlockTransform,
	blocks: Block[]
): boolean {
	if ( typeof transform.isMatch !== 'function' ) {
		return true;
	}
	if ( transform.isMultiBlock ) {
		return transform.isMatch(
			blocks.map( ( block ) => block.attributes ),
			blocks
		);
	}
	return transform.isMatch( blocks[ 0 ].attributes, blocks[ 0 ] );
}

function isTransformSameAsGroupAction(
	blocks: Block[],
	groupingBlockName: string
): boolean {
	const fromTransforms = getBlockTransforms(
		'from',
		groupingBlockName
	).filter(
		(
			transform
		): transform is NormalizedBlockTransform< BlockBlockTransform > =>
			transform.type === 'block'
	);
	const groupingBlockTransform = findTransform(
		fromTransforms,
		( transform ) =>
			!! transform.isMultiBlock && isWildcardBlockTransform( transform )
	);

	// When the grouping block has no wildcard transform with
	// `__experimentalConvert`, `groupBlocks()` falls back to
	// `switchToBlockType()`, so both commands run the same transform.
	if (
		! groupingBlockTransform ||
		! (
			'__experimentalConvert' in groupingBlockTransform &&
			groupingBlockTransform.__experimentalConvert
		)
	) {
		return true;
	}

	const isMultiBlock = blocks.length > 1;
	const firstBlockName = blocks[ 0 ].name;
	const isMatchingTransform = (
		transform: BlockBlockTransform,
		targetBlockName: string
	) =>
		! transform.variationName &&
		( isWildcardBlockTransform( transform ) ||
			transform.blocks.includes( targetBlockName ) ) &&
		( ! isMultiBlock || !! transform.isMultiBlock ) &&
		matchesTransformSource( transform, blocks );

	const toTransforms = getBlockTransforms( 'to', firstBlockName ).filter(
		(
			transform
		): transform is NormalizedBlockTransform< BlockBlockTransform > =>
			transform.type === 'block'
	);
	// A matching `to` transform takes precedence in `switchToBlockType()`,
	// while `groupBlocks()` always uses the wildcard `from` transform.
	const hasMatchingToTransform = !! findTransform(
		toTransforms,
		( transform ) => isMatchingTransform( transform, groupingBlockName )
	);
	if ( hasMatchingToTransform ) {
		return false;
	}

	const matchingFromTransform = findTransform(
		fromTransforms,
		( transform ) => isMatchingTransform( transform, firstBlockName )
	);
	return matchingFromTransform === groupingBlockTransform;
}

const getTransformCommands = () =>
	function useTransformCommands() {
		const { replaceBlocks, multiSelect } = useDispatch( blockEditorStore );
		const {
			blocks,
			clientIds,
			canRemove,
			possibleBlockTransformations,
			invalidSelection,
			isGroupable,
			groupingBlockName,
		} = useSelect( ( select ): TransformCommandsSelection => {
			const {
				getBlockRootClientId,
				getBlockTransformItems,
				getSelectedBlockClientIds,
				getBlocksByClientId,
				canRemoveBlocks,
				isGroupable: _isGroupable,
			} = select( blockEditorStore );

			const selectedBlockClientIds = getSelectedBlockClientIds();
			const selectedBlocks = getBlocksByClientId(
				selectedBlockClientIds
			);

			// selectedBlocks can have `null`s when something tries to call `selectBlock` with an inexistent clientId.
			// These nulls will cause fatal errors down the line.
			// In order to prevent discrepancies between selectedBlockClientIds and selectedBlocks, we effectively treat the entire selection as invalid.
			// @see https://github.com/WordPress/gutenberg/pull/59410#issuecomment-2006304536
			if ( selectedBlocks.filter( ( block ) => ! block ).length > 0 ) {
				return {
					invalidSelection: true,
				};
			}

			const rootClientId = getBlockRootClientId(
				selectedBlockClientIds[ 0 ]
			);
			return {
				blocks: selectedBlocks as Block[],
				clientIds: selectedBlockClientIds,
				// Block type icons are normalized to descriptors.
				possibleBlockTransformations: getBlockTransformItems(
					// The selection has no missing blocks here.
					selectedBlocks as Block[],
					rootClientId
				) as TransformCommandItem[],
				canRemove: canRemoveBlocks( selectedBlockClientIds ),
				isGroupable: !! _isGroupable(),
				groupingBlockName: select( blocksStore ).getGroupingBlockName(),
				invalidSelection: false,
			};
		}, [] );

		if ( invalidSelection ) {
			return {
				isLoading: false,
				commands: [],
			};
		}
		const isTemplate = blocks.length === 1 && isTemplatePart( blocks[ 0 ] );

		function selectForMultipleBlocks( insertedBlocks: Block[] ) {
			if ( insertedBlocks.length > 1 ) {
				multiSelect(
					insertedBlocks[ 0 ].clientId,
					insertedBlocks[ insertedBlocks.length - 1 ].clientId
				);
			}
		}

		// Simple block transformation based on the `Block Transforms` API.
		function onBlockTransform( name: string, variationName?: string ) {
			// Commands are only built for a valid selection.
			const newBlocks = switchToBlockType( blocks!, name, variationName );
			// A listed transformation switches the blocks.
			replaceBlocks( clientIds!, newBlocks! );
			selectForMultipleBlocks( newBlocks! );
		}

		/**
		 * The `isTemplate` check is a stopgap solution here.
		 * Ideally, the Transforms API should handle this
		 * by allowing to exclude blocks from wildcard transformations.
		 */
		const hasPossibleBlockTransformations =
			!! possibleBlockTransformations.length && canRemove && ! isTemplate;

		if (
			! clientIds ||
			clientIds.length < 1 ||
			! hasPossibleBlockTransformations
		) {
			return { isLoading: false, commands: [] };
		}

		const filteredBlockTransformations =
			isGroupable && groupingBlockName
				? possibleBlockTransformations.filter(
						( transformation ) =>
							transformation.name !== groupingBlockName ||
							!! transformation.variationName ||
							! isTransformSameAsGroupAction(
								blocks,
								groupingBlockName
							)
					)
				: possibleBlockTransformations;

		const commands = filteredBlockTransformations.map(
			( transformation ) => {
				const { id, name, title, icon, variationName } = transformation;
				/*
				 * Command menu uses Icon from @wordpress/icons, which expects a ReactElement
				 * (cloneElement). Normalize to blockDefaultIcon to avoid crash. See #55668 / PR #55676.
				 */
				const blockIcon =
					! icon?.src || icon?.src === 'block-default'
						? {
								src: blockDefaultIcon,
							}
						: icon;

				return {
					name:
						'core/block-editor/transform-to-' +
						( id || name ).replace( /\//g, '-' ),
					/* translators: %s: Block or block variation name. */
					label: sprintf( __( 'Transform to %s' ), title! ), // Transform items have a title.
					// Block icons are elements; see the note above.
					icon: blockIcon?.src as ReactElement | undefined,
					category: 'command' as const,
					callback: ( { close }: { close: () => void } ) => {
						onBlockTransform( name, variationName );
						close();
					},
				};
			}
		);

		return { isLoading: false, commands };
	};

const getQuickActionsCommands = () =>
	function useQuickActionsCommands() {
		const {
			clientIds,
			isUngroupable,
			isGroupable,
			blockVisibilitySetting,
			canInsertDefaultBlock,
		} = useSelect( ( select ) => {
			const {
				getSelectedBlockClientIds,
				getSettings,
				getBlockRootClientId,
				getBlockListSettings,
				canInsertBlockType,
				isUngroupable: _isUngroupable,
				isGroupable: _isGroupable,
			} = select( blockEditorStore );
			const selectedBlockClientIds = getSelectedBlockClientIds();
			const rootClientId = selectedBlockClientIds.length
				? getBlockRootClientId( selectedBlockClientIds[ 0 ] )
				: null;
			const defaultBlock = rootClientId
				? getBlockListSettings( rootClientId )?.defaultBlock
				: undefined;

			return {
				clientIds: selectedBlockClientIds,
				canInsertDefaultBlock:
					selectedBlockClientIds.length > 0 &&
					canInsertBlockType(
						defaultBlock?.name ??
							select( blocksStore ).getDefaultBlockName(),
						rootClientId
					),
				isUngroupable: _isUngroupable(),
				isGroupable: _isGroupable(),
				blockVisibilitySetting: (
					getSettings().__experimentalFeatures as
						| { blockVisibility?: { allowEditing?: boolean } }
						| undefined
				 )?.blockVisibility?.allowEditing,
			};
		}, [] );
		const {
			canInsertBlockType,
			getBlockRootClientId,
			getBlocksByClientId,
			canRemoveBlocks,
			isBlockHiddenAnywhere,
			canEditBlocksVisibility,
		} = unlock( useSelect( blockEditorStore ) );
		const { getGroupingBlockName } = useSelect( blocksStore );

		const blocks = getBlocksByClientId( clientIds );

		const blockEditorDispatch = useDispatch( blockEditorStore );
		const {
			removeBlocks,
			replaceBlocks,
			duplicateBlocks,
			insertAfterBlock,
			insertBeforeBlock,
		} = blockEditorDispatch;

		const onGroup = () => {
			if ( ! blocks.length ) {
				return;
			}

			const groupingBlockName = getGroupingBlockName();

			// A grouping block type is registered.
			const newBlocks = groupBlocks( blocks, groupingBlockName! );

			if ( ! newBlocks ) {
				return;
			}
			replaceBlocks( clientIds, newBlocks );
		};
		const onUngroup = () => {
			if ( ! blocks.length ) {
				return;
			}

			const innerBlocks = blocks[ 0 ].innerBlocks;

			if ( ! innerBlocks.length ) {
				return;
			}

			replaceBlocks( clientIds, innerBlocks );
		};

		if ( ! clientIds || clientIds.length < 1 ) {
			return { isLoading: false, commands: [] };
		}

		const { showViewportModal } = unlock( blockEditorDispatch );
		const rootClientId = getBlockRootClientId( clientIds[ 0 ] );
		const canDuplicate = blocks.every( ( block: Block | null ) => {
			return (
				!! block &&
				hasBlockSupport( block.name, 'multiple', true ) &&
				canInsertBlockType( block.name, rootClientId )
			);
		} );
		const canRemove = canRemoveBlocks( clientIds );

		const commands = [];

		if ( canDuplicate ) {
			commands.push( {
				name: 'duplicate',
				label: __( 'Duplicate' ),
				callback: () => duplicateBlocks( clientIds, true ),
				icon: copy,
			} );
		}

		if ( canInsertDefaultBlock ) {
			commands.push(
				{
					name: 'add-before',
					label: __( 'Add before' ),
					callback: () => {
						insertBeforeBlock( clientIds[ 0 ] );
					},
					icon: add,
				},
				{
					name: 'add-after',
					label: __( 'Add after' ),
					callback: () => {
						insertAfterBlock( clientIds[ clientIds.length - 1 ] );
					},
					icon: add,
				}
			);
		}

		if ( isGroupable ) {
			commands.push( {
				name: 'Group',
				label: __( 'Group' ),
				callback: onGroup,
				icon: group,
			} );
		}

		if ( isUngroupable ) {
			commands.push( {
				name: 'ungroup',
				label: __( 'Ungroup' ),
				callback: onUngroup,
				icon: ungroup,
			} );
		}

		if ( canRemove ) {
			commands.push( {
				name: 'remove',
				label: __( 'Delete' ),
				callback: () => removeBlocks( clientIds, true ),
				icon: remove,
			} );
		}

		if (
			canEditBlocksVisibility( clientIds ) &&
			blockVisibilitySetting !== false
		) {
			const hasHiddenBlock = clientIds.some( ( id ) =>
				isBlockHiddenAnywhere( id )
			);
			commands.push( {
				name: 'toggle-visibility',
				label: hasHiddenBlock ? __( 'Show' ) : __( 'Hide' ),
				callback: () => showViewportModal( clientIds ),
				icon: hasHiddenBlock ? seen : unseen,
			} );
		}

		return {
			isLoading: false,
			commands: commands.map( ( command ) => ( {
				...command,
				name: 'core/block-editor/action-' + command.name,
				category: 'command' as const,
				callback: ( { close }: { close: () => void } ) => {
					command.callback();
					close();
				},
			} ) ),
		};
	};

export const useBlockCommands = () => {
	useCommandLoader( {
		name: 'core/block-editor/blockTransforms',
		hook: getTransformCommands(),
	} );
	useCommandLoader( {
		name: 'core/block-editor/blockQuickActions',
		hook: getQuickActionsCommands(),
		context: 'block-selection-edit',
	} );
};
