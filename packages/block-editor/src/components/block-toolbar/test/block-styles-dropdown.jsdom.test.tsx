import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import type { Mock } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useDispatch, useSelect } from '@wordpress/data';
import { registerBlockType, unregisterBlockType } from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import BlockStylesDropdown from '../block-styles-dropdown';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
	useDispatch: vi.fn(),
} ) );

const mockedUseSelect = useSelect as Mock<
	( mapSelect: ( select: unknown ) => unknown ) => unknown
>;
const mockedUseDispatch = useDispatch as Mock< () => unknown >;

describe( 'BlockStylesDropdown', () => {
	const quoteBlock = {
		clientId: 'quote-1',
		name: 'core/quote',
		attributes: { className: 'is-style-plain' },
		innerBlocks: [],
		isValid: true,
	};

	beforeAll( () => {
		registerBlockType( 'core/quote', {
			apiVersion: 3,
			title: 'Quote',
			category: 'text',
			edit: () => null,
			save: () => null,
		} as unknown as BlockConfiguration );
	} );

	afterAll( () => {
		unregisterBlockType( 'core/quote' );
	} );

	beforeEach( () => {
		vi.clearAllMocks();
		mockedUseDispatch.mockReturnValue( {
			updateBlockAttributes: vi.fn(),
		} );
		mockedUseSelect.mockImplementation( ( mapSelect ) =>
			mapSelect( ( storeName: unknown ) => {
				const name =
					typeof storeName === 'string'
						? storeName
						: ( storeName as { name?: string } )?.name;
				if ( name === 'core/blocks' ) {
					return {
						getBlockStyles: () => [
							{
								name: 'default',
								label: 'Default',
								isDefault: true,
							},
							{ name: 'plain', label: 'Plain' },
						],
					};
				}
				return {
					getBlock: () => quoteBlock,
				};
			} )
		);
	} );

	it( 'opens legacy DropdownMenu and renders styles without requiring Menu.Root', async () => {
		const user = userEvent.setup();
		render(
			<BlockStylesDropdown
				clientIds={ [ quoteBlock.clientId ] }
				label="Quote"
			>
				<span>Icon</span>
			</BlockStylesDropdown>
		);

		await user.click( screen.getByRole( 'button', { name: 'Quote' } ) );
		const menu = await screen.findByRole( 'menu', { name: 'Quote' } );
		const items = within( menu ).getAllByRole( 'menuitem' );
		expect( items.map( ( item ) => item.textContent ) ).toEqual( [
			'Default',
			'Plain',
		] );
	} );
} );
