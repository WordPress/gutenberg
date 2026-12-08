import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { Block } from '@wordpress/blocks';
import Inserter from '../';

const sampleBlock = {
	clientId: 'block-1',
	name: 'core/paragraph',
	isValid: true,
	attributes: {},
	innerBlocks: [],
} as Block;

const mockOnClose = vi.fn();

vi.mock(
	import( '@wordpress/components' ),
	() =>
		( {
			Dropdown: ( {
				renderContent,
			}: {
				renderContent: ( args: { onClose: () => void } ) => ReactNode;
			} ) => <>{ renderContent( { onClose: mockOnClose } ) }</>,
			Button: ( { children }: { children?: ReactNode } ) => (
				<button type="button">{ children }</button>
			),
		} ) as unknown as typeof import( '@wordpress/components' )
);

vi.mock(
	import( '@wordpress/data' ),
	() =>
		( {
			useDispatch: () => ( { insertBlock: vi.fn() } ),
			useSelect: ( selector: unknown ) => {
				const blockEditorSelectors = {
					getBlockRootClientId: () => undefined,
					hasInserterItems: () => true,
					getAllowedBlocks: () => [],
					getDirectInsertBlock: () => null,
					getBlockListSettings: () => ( {} ),
					getBlock: () => null,
					getBlockIndex: () => 0,
					getBlockOrder: () => [],
					getBlockSelectionEnd: () => undefined,
					getPreviousBlockClientId: () => undefined,
				};
				const blocksSelectors = {
					getBlockVariations: () => [],
					getBlockType: () => null,
					getActiveBlockVariation: () => null,
				};

				if ( typeof selector === 'function' ) {
					return (
						selector as (
							select: (
								store: string
							) => Record< string, unknown >
						) => unknown
					 )( ( store ) =>
						store === 'core/blocks'
							? blocksSelectors
							: blockEditorSelectors
					);
				}

				return selector === 'core/blocks'
					? blocksSelectors
					: blockEditorSelectors;
			},
		} ) as unknown as typeof import( '@wordpress/data' )
);

vi.mock(
	import( '../../../store' ),
	() =>
		( {
			store: 'core/block-editor',
		} ) as unknown as typeof import( '../../../store' )
);

vi.mock(
	import( '@wordpress/blocks' ),
	() =>
		( {
			createBlock: vi.fn(),
			getBlockLabel: vi.fn(),
			store: 'core/blocks',
		} ) as unknown as typeof import( '@wordpress/blocks' )
);

vi.mock(
	import( '../menu' ),
	() =>
		( {
			default: () => null,
		} ) as unknown as typeof import( '../menu' )
);

vi.mock(
	import( '../quick-inserter' ),
	() =>
		( {
			default: ( {
				onSelect,
			}: {
				onSelect?: ( blocks: Block | Block[] ) => void;
			} ) => (
				<>
					<button type="button" onClick={ () => onSelect?.( [] ) }>
						Select empty
					</button>
					<button
						type="button"
						onClick={ () => onSelect?.( [ sampleBlock ] ) }
					>
						Select block
					</button>
				</>
			),
		} ) as unknown as typeof import( '../quick-inserter' )
);

describe( 'Inserter', () => {
	it( 'passes undefined instead of an empty array to onSelectOrClose when QuickInserter selects no blocks', async () => {
		const user = userEvent.setup();
		const onSelectOrClose = vi.fn();

		render(
			<Inserter
				__experimentalIsQuick
				onSelectOrClose={ onSelectOrClose }
			/>
		);

		await user.click(
			screen.getByRole( 'button', { name: 'Select empty' } )
		);
		expect( onSelectOrClose ).toHaveBeenCalledTimes( 1 );
		expect( onSelectOrClose ).toHaveBeenCalledWith( undefined );
		expect( mockOnClose ).toHaveBeenCalledTimes( 1 );

		await user.click(
			screen.getByRole( 'button', { name: 'Select block' } )
		);
		expect( onSelectOrClose ).toHaveBeenCalledTimes( 2 );
		expect( onSelectOrClose ).toHaveBeenLastCalledWith( sampleBlock );
	} );
} );
