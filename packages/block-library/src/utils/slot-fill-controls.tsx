import { BlockControls, InspectorControls } from '@wordpress/block-editor';
import { ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { Notice, Stack } from '@wordpress/ui';
import { __, _n, sprintf } from '@wordpress/i18n';
import type { SlotFills } from './slot-fills';

interface SlotFillControlsProps {
	/** The block's `slots` attribute. */
	fills: SlotFills | undefined;
	/** The names of fills that no Slot uses any more. */
	unusedFillNames: string[];
	/** Sets the block's `slots` attribute. */
	setFills: ( fills: SlotFills | undefined ) => void;
	/** Whether to show a Reset button for the fills in the toolbar. */
	showReset?: boolean;
}

/**
 * Controls for the blocks a Pattern or Template Part block fills its Slots
 * with: a Reset button, and a notice for fills whose Slot is gone.
 *
 * @param props                 Props.
 * @param props.fills           The block's `slots` attribute.
 * @param props.unusedFillNames The names of fills that no Slot uses any more.
 * @param props.setFills        Sets the block's `slots` attribute.
 * @param props.showReset       Whether to show a Reset button in the toolbar.
 * @return The controls.
 */
export default function SlotFillControls( {
	fills,
	unusedFillNames,
	setFills,
	showReset = false,
}: SlotFillControlsProps ) {
	const removeUnusedFills = () => {
		const nextFills = { ...fills };
		for ( const name of unusedFillNames ) {
			delete nextFills[ name ];
		}
		setFills( Object.keys( nextFills ).length ? nextFills : undefined );
	};

	return (
		<>
			{ showReset && (
				<BlockControls group="other">
					<ToolbarGroup>
						<ToolbarButton
							onClick={ () => setFills( undefined ) }
							disabled={ ! fills }
						>
							{ __( 'Reset' ) }
						</ToolbarButton>
					</ToolbarGroup>
				</BlockControls>
			) }
			{ unusedFillNames.length > 0 && (
				<InspectorControls>
					<Stack
						direction="column"
						className="block-library-slot-fill-controls__notice"
					>
						<Notice.Root intent="warning">
							<Notice.Description>
								{ sprintf(
									/* translators: %s: The names of slots, separated by commas. */
									_n(
										'This block has content for a slot that no longer exists: %s.',
										'This block has content for slots that no longer exist: %s.',
										unusedFillNames.length
									),
									unusedFillNames.join( ', ' )
								) }
							</Notice.Description>
							<Notice.Actions>
								<Notice.ActionButton
									variant="outline"
									onClick={ removeUnusedFills }
								>
									{ __( 'Remove' ) }
								</Notice.ActionButton>
							</Notice.Actions>
						</Notice.Root>
					</Stack>
				</InspectorControls>
			) }
		</>
	);
}
