import clsx from 'clsx';
import {
	BlockContextProvider,
	BlockControls,
	InnerBlocks,
	InspectorControls,
	store as blockEditorStore,
	useBlockEditingMode,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { PanelBody, ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { InputControl, Notice, Stack } from '@wordpress/ui';
import { __ } from '@wordpress/i18n';
import type { BlockEditProps } from '@wordpress/blocks';
import type { SlotFills } from '../utils/slot-fills';
import type { SlotAttributes } from './types';

const SLOT_OWNERS = [ 'core/block', 'core/template-part' ];
const NAME_SEPARATOR = '\n';

// The blocks in a Slot are this instance's own, not the synced pattern's, so
// the pattern's overrides don't apply to them. Without this, the Pattern
// block's context would make their text read only, as it does for the
// pattern's blocks that don't allow overrides.
const SLOT_CONTEXT = { 'pattern/overrides': undefined };

export default function SlotEdit( {
	attributes: { name },
	setAttributes,
	clientId,
}: BlockEditProps< SlotAttributes > ) {
	const { ownerClientId, fill, hasInnerBlocks, otherNames } = useSelect(
		( select ) => {
			const {
				getBlockAttributes,
				getBlockCount,
				getBlockParentsByBlockName,
				getBlocksByName,
			} = select( blockEditorStore );
			// The Pattern or Template Part block that fills this Slot.
			const getOwner = ( id: string ): string | undefined =>
				getBlockParentsByBlockName( id, SLOT_OWNERS, true )[ 0 ];
			const owner = getOwner( clientId );
			const fills = owner
				? ( getBlockAttributes( owner )?.slots as
						SlotFills | undefined )
				: undefined;
			return {
				ownerClientId: owner,
				fill: name ? fills?.[ name ] : undefined,
				hasInnerBlocks: getBlockCount( clientId ) > 0,
				// The names of the other Slots of the same synced pattern or
				// template part, as a string, so the selector's result is stable.
				otherNames: ( getBlocksByName( 'core/slot' ) as string[] )
					.filter(
						( id ) => id !== clientId && getOwner( id ) === owner
					)
					.map( ( id ) => getBlockAttributes( id )?.name )
					.filter( ( otherName ) => typeof otherName === 'string' )
					.join( NAME_SEPARATOR ),
			};
		},
		[ clientId, name ]
	);
	const { updateBlockAttributes } = useDispatch( blockEditorStore );
	const registry = useRegistry();

	// In a template or pattern instance, the Slot's settings come from the
	// template part or synced pattern, so its name isn't edited here.
	const canEditSettings = useBlockEditingMode() === 'default';

	const usedNames = otherNames ? otherNames.split( NAME_SEPARATOR ) : [];
	const isDuplicate = !! name && usedNames.includes( name );

	// Removes this Slot's fill from the block that fills it, so the Slot
	// shows the synced pattern's or template part's own blocks again.
	const resetFill = () => {
		if ( ! ownerClientId || ! name ) {
			return;
		}
		const fills = registry
			.select( blockEditorStore )
			.getBlockAttributes( ownerClientId )?.slots as
			SlotFills | undefined;
		const nextFills = { ...fills };
		delete nextFills[ name ];
		updateBlockAttributes( ownerClientId, {
			slots: Object.keys( nextFills ).length ? nextFills : undefined,
		} );
	};

	const blockProps = useBlockProps( {
		className: clsx( { 'is-empty': ! hasInnerBlocks } ),
	} );
	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		templateLock: false,
		renderAppender: hasInnerBlocks
			? undefined
			: InnerBlocks.ButtonBlockAppender,
	} );

	return (
		<>
			{ canEditSettings && (
				<InspectorControls>
					<PanelBody title={ __( 'Settings' ) }>
						<Stack direction="column" gap="md">
							<InputControl
								label={ __( 'Name' ) }
								description={ __(
									'Each place the synced pattern or template part is used saves its own blocks for the slot under this name. Changing it disconnects the blocks saved under the old name.'
								) }
								value={ name ?? '' }
								onValueChange={ ( nextName ) =>
									setAttributes( { name: nextName } )
								}
							/>
							{ ! name && (
								<Notice.Root intent="warning">
									<Notice.Description>
										{ __(
											'Give the slot a name, so each place it’s used can fill it.'
										) }
									</Notice.Description>
								</Notice.Root>
							) }
							{ isDuplicate && (
								<Notice.Root intent="warning">
									<Notice.Description>
										{ __(
											'Another slot has this name. Only the first slot with a name is filled.'
										) }
									</Notice.Description>
								</Notice.Root>
							) }
						</Stack>
					</PanelBody>
				</InspectorControls>
			) }
			{ ownerClientId && name && (
				<BlockControls group="other">
					<ToolbarGroup>
						<ToolbarButton
							disabled={ fill === undefined }
							onClick={ resetFill }
						>
							{ __( 'Reset' ) }
						</ToolbarButton>
					</ToolbarGroup>
				</BlockControls>
			) }
			<BlockContextProvider value={ SLOT_CONTEXT }>
				<div { ...innerBlocksProps } />
			</BlockContextProvider>
		</>
	);
}
