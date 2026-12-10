import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useSelect } from '@wordpress/data';
import { MenuItem, SlotFillProvider } from '@wordpress/components';
import BlockSettingsMenuControls from '..';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
} ) );

vi.mock( '../../block-lock', () => ( {
	BlockLockMenuItem: () => null,
	useBlockLock: () => ( { canLock: false, isLocked: false } ),
} ) );

vi.mock( '../../block-rename', () => ( {
	BlockRenameControl: () => null,
	useBlockRename: () => ( { canRename: false } ),
} ) );

vi.mock( '../../convert-to-group-buttons', () => ( {
	ConvertToGroupButton: () => null,
	useConvertToGroupButtonProps: () => ( {
		isGroupable: false,
		isUngroupable: false,
		blocksSelection: [],
		groupingBlockName: 'core/group',
	} ),
} ) );

const mockedUseSelect = useSelect as Mock<
	( mapSelect: ( select: unknown ) => unknown ) => unknown
>;

describe( 'BlockSettingsMenuControls', () => {
	beforeEach( () => {
		mockedUseSelect.mockImplementation( () => ( {
			selectedBlocks: [ 'core/paragraph' ],
			selectedClientIds: [ 'client-1' ],
			isContentOnly: false,
			canToggleSelectedBlocksVisibility: false,
			canEdit: true,
		} ) );
	} );

	it( 'does not render a menu group when there are no fills or default controls', () => {
		render(
			<SlotFillProvider>
				<BlockSettingsMenuControls.Slot />
			</SlotFillProvider>
		);

		expect( screen.queryByRole( 'group' ) ).not.toBeInTheDocument();
	} );

	it( 'renders a menu group when a fill is provided', () => {
		render(
			<SlotFillProvider>
				<BlockSettingsMenuControls>
					<MenuItem>Custom control</MenuItem>
				</BlockSettingsMenuControls>
				<BlockSettingsMenuControls.Slot />
			</SlotFillProvider>
		);

		expect( screen.getByRole( 'group' ) ).toBeVisible();
		expect(
			screen.getByRole( 'menuitem', { name: 'Custom control' } )
		).toBeVisible();
	} );
} );
