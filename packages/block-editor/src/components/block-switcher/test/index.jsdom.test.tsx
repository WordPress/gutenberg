import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
	vi,
} from 'vitest';
import type { Mock } from 'vitest';
import { memo } from '@wordpress/element';
import { act, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useDispatch, useSelect } from '@wordpress/data';
import { registerBlockType, unregisterBlockType } from '@wordpress/blocks';
import type { Block, BlockConfiguration } from '@wordpress/blocks';
import { copy } from '@wordpress/icons';
import { BlockSwitcher } from '../';

globalThis.wpVitest.mockPointerEvent();
globalThis.wpVitest.mockScrollIntoView();

const mockReplaceBlocks = vi.fn();
const mockMultiSelect = vi.fn();
const mockUpdateBlockAttributes = vi.fn();

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
	useDispatch: vi.fn(),
} ) );
vi.mock( import( '../../block-title/use-block-display-title' ), () => ( {
	default: vi.fn().mockReturnValue( 'Block Name' ),
} ) );
vi.mock( import( '../../block-preview' ), () => ( {
	default: memo( function MockBlockPreview( {
		blocks,
	}: {
		blocks?: Block | Block[] | null;
	} ) {
		const normalized = (
			Array.isArray( blocks ) ? blocks : [ blocks ]
		).filter( Boolean ) as Block[];
		return (
			<div
				data-testid="block-preview"
				data-blocks={ normalized.map( ( b ) => b.name ).join( ',' ) }
			/>
		);
	} ) as never,
} ) );

// The mocked hook returns what each test sets up.
const mockedUseSelect = useSelect as Mock<
	( mapSelect: ( select: unknown ) => unknown ) => unknown
>;
const mockedUseDispatch = useDispatch as Mock< () => unknown >;

describe( 'BlockSwitcher', () => {
	const headingBlock1 = {
		attributes: {
			content: [ 'How are you?' ],
			level: 2,
		},
		innerBlocks: [],
		isValid: true,
		name: 'core/heading',
		originalContent: '<h2>How are you?</h2>',
		clientId: 'a1303fd6-3e60-4fff-a770-0e0ea656c5b9',
	};
	const headingBlockType = {
		apiVersion: 3,
		category: 'text',
		title: 'Heading',
		edit: () => {},
		save: () => {},
		transforms: {
			to: [
				{
					type: 'block',
					blocks: [ 'core/paragraph' ],
					transform: () => ( {
						clientId: 'paragraph-client-id',
						name: 'core/paragraph',
						attributes: {},
						innerBlocks: [],
						isValid: true,
					} ),
				},
				{
					type: 'block',
					blocks: [ 'core/paragraph' ],
					transform: () => ( {
						clientId: 'paragraph-client-id',
						name: 'core/paragraph',
						attributes: {},
						innerBlocks: [],
						isValid: true,
					} ),
					isMultiBlock: true,
				},
			],
		},
	};
	const paragraphBlockType = {
		apiVersion: 3,
		category: 'text',
		title: 'Paragraph',
		edit: () => {},
		save: () => {},
		transforms: {
			to: [
				{
					type: 'block',
					blocks: [ 'core/heading' ],
					transform: () => {},
				},
			],
		},
	};
	const columnsBlockType = {
		apiVersion: 3,
		category: 'design',
		title: 'Columns',
		edit: () => {},
		save: () => {},
		transforms: {
			from: [
				{
					type: 'block',
					blocks: [ '*' ],
					isMultiBlock: true,
					__experimentalConvert: () => ( {
						clientId: 'columns-client-id',
						name: 'core/columns',
						attributes: {},
						innerBlocks: [],
						isValid: true,
					} ),
				},
			],
		},
	};
	const groupBlockType = {
		apiVersion: 3,
		category: 'design',
		title: 'Group',
		edit: () => {},
		save: () => {},
		transforms: {
			from: [
				{
					type: 'block',
					blocks: [ '*' ],
					isMultiBlock: true,
					__experimentalConvert: () => ( {
						clientId: 'group-client-id',
						name: 'core/group',
						attributes: {},
						innerBlocks: [],
						isValid: true,
					} ),
				},
			],
		},
	};

	beforeAll( () => {
		registerBlockType(
			'core/heading',
			// A partial block type, with what the transforms read.
			headingBlockType as unknown as BlockConfiguration
		);
		registerBlockType(
			'core/paragraph',
			// A partial block type, with what the transforms read.
			paragraphBlockType as unknown as BlockConfiguration
		);
		registerBlockType(
			'core/columns',
			columnsBlockType as unknown as BlockConfiguration
		);
		registerBlockType(
			'core/group',
			groupBlockType as unknown as BlockConfiguration
		);
	} );

	afterAll( () => {
		unregisterBlockType( 'core/heading' );
		unregisterBlockType( 'core/paragraph' );
		unregisterBlockType( 'core/columns' );
		unregisterBlockType( 'core/group' );
	} );

	beforeEach( () => {
		vi.clearAllMocks();
		mockedUseDispatch.mockReturnValue( {
			replaceBlocks: mockReplaceBlocks,
			multiSelect: mockMultiSelect,
			updateBlockAttributes: mockUpdateBlockAttributes,
		} );
	} );

	function setupStoreSelectors( {
		blocks = [ headingBlock1 ],
		possibleBlockTransformations = [],
		patterns = [],
		canRemove = true,
		styles = [],
		variations = [],
		activeVariation,
	}: {
		blocks?: unknown[];
		possibleBlockTransformations?: unknown[];
		patterns?: unknown[];
		canRemove?: boolean;
		styles?: unknown[];
		variations?: unknown[];
		activeVariation?: unknown;
	} ) {
		mockedUseSelect.mockImplementation( ( mapSelect ) =>
			mapSelect( ( storeName: unknown ) => {
				const name =
					typeof storeName === 'string'
						? storeName
						: ( storeName as { name?: string } )?.name;
				if ( name === 'core/blocks' ) {
					return {
						getBlockStyles: () => styles,
						getBlockVariations: () => variations,
						getActiveBlockVariation: () => activeVariation,
					};
				}
				return {
					getBlocksByClientId: () => blocks,
					getBlockRootClientId: () => null,
					getBlockTransformItems: () => possibleBlockTransformations,
					__experimentalGetPatternTransformItems: () => patterns,
					canRemoveBlocks: () => canRemove,
					getBlockName: () =>
						( blocks[ 0 ] as { name: string } )?.name,
					getBlockAttributes: () =>
						( blocks[ 0 ] as { attributes?: unknown } )?.attributes,
					getBlock: () => blocks[ 0 ],
				};
			} )
		);
	}

	test( 'should render switcher with block transforms', async () => {
		mockedUseSelect.mockImplementation( () => ( {
			possibleBlockTransformations: [
				{
					name: 'core/heading',
					title: headingBlockType.title,
					frecency: 1,
				},
				{
					name: 'core/paragraph',
					title: paragraphBlockType.title,
					frecency: 1,
				},
			],
			blocks: [ headingBlock1 ],
			patterns: [],
			isUsingBindings: false,
			canRemove: true,
		} ) );
		const user = userEvent.setup();
		render(
			<BlockSwitcher
				clientIds={ [ headingBlock1.clientId ] }
				label="Block Name"
			/>
		);
		const toggle = screen.getByRole( 'button', {
			name: 'Block Name',
			expanded: false,
		} );
		expect( toggle ).toBeVisible();
		// eslint-disable-next-line testing-library/no-node-access -- Assert connected block toolbar tint hook class.
		expect( toggle.closest( '.block-editor-block-switcher' ) ).toBeTruthy();
		expect(
			screen.queryByRole( 'menu', {
				name: 'Block Name',
			} )
		).not.toBeInTheDocument();
		await user.type(
			screen.getByRole( 'button', {
				name: 'Block Name',
				expanded: false,
			} ),
			'[ArrowDown]'
		);
		await waitFor( () =>
			expect(
				screen.getByRole( 'button', {
					name: 'Block Name',
					expanded: true,
				} )
			).toBeVisible()
		);
		const dropdown = screen.getByRole( 'menu', {
			name: 'Block Name',
		} );
		await waitFor( () => expect( dropdown ).toBeVisible() );
		const items = within( dropdown ).getAllByRole( 'menuitem' );
		expect( items ).toHaveLength( 2 );
		expect( items[ 0 ] ).toHaveTextContent( paragraphBlockType.title );
		expect( items[ 1 ] ).toHaveTextContent( headingBlockType.title );
	} );

	test( 'should render message for no available transforms', async () => {
		mockedUseSelect.mockImplementation( () => ( {
			possibleBlockTransformations: [],
			blocks: [ headingBlock1 ],
			patterns: [],
			isUsingBindings: false,
			canRemove: false,
			icon: copy,
		} ) );
		render(
			<BlockSwitcher
				clientIds={ [ headingBlock1.clientId ] }
				label="Block Name"
			/>
		);
		const user = userEvent.setup();
		await user.type(
			screen.getByRole( 'button', {
				name: 'Block Name',
				expanded: false,
			} ),
			'[ArrowDown]'
		);
		await waitFor( () =>
			expect(
				screen.getByRole( 'button', {
					name: 'Block Name',
					expanded: true,
				} )
			).toBeVisible()
		);
		const menu = screen.getByRole( 'menu', {
			name: 'Block Name',
		} );
		expect( menu ).toHaveTextContent( 'No transforms.' );
		expect(
			within( menu ).queryByRole( 'paragraph' )
		).not.toBeInTheDocument();
		const disabledItem = within( menu ).getByRole( 'menuitem', {
			name: 'No transforms.',
		} );
		expect( disabledItem ).toHaveAttribute( 'aria-disabled', 'true' );
		expect( disabledItem ).toHaveAttribute( 'data-disabled' );
	} );

	test( 'should render More… submenu without separator above it and separator before Styles and Patterns', async () => {
		setupStoreSelectors( {
			possibleBlockTransformations: [
				{
					id: 'core/paragraph',
					name: 'core/paragraph',
					title: 'Paragraph',
					frecency: 1,
				},
				{
					id: 'core/columns',
					name: 'core/columns',
					title: 'Columns',
					frecency: 0.5,
				},
				{
					id: 'core/group',
					name: 'core/group',
					title: 'Group',
					frecency: 0.2,
				},
			],
			styles: [
				{ name: 'default', label: 'Default', isDefault: true },
				{ name: 'outline', label: 'Outline' },
			],
			patterns: [
				{
					name: 'test/heading-pattern',
					title: 'Hero Heading',
					blocks: [ { ...headingBlock1, clientId: 'pat-1' } ],
				},
			],
		} );
		const user = userEvent.setup();
		render(
			<BlockSwitcher
				clientIds={ [ headingBlock1.clientId ] }
				label="Block Name"
			/>
		);

		await user.click(
			screen.getByRole( 'button', { name: 'Block Name' } )
		);

		const rootMenu = await screen.findByRole( 'menu', {
			name: 'Block Name',
		} );
		const transformGroup = within( rootMenu ).getByRole( 'group', {
			name: 'Transform to',
		} );
		expect(
			within( transformGroup )
				.getAllByRole( 'menuitem' )
				.map( ( item ) => item.textContent )
		).toEqual( [ 'Paragraph', 'More…' ] );

		// No separator inside the Transform to group above More….
		expect(
			within( transformGroup ).queryByRole( 'separator' )
		).not.toBeInTheDocument();

		// One separator in the root menu between Transform to and Styles / Patterns.
		const separators = within( rootMenu ).getAllByRole( 'separator' );
		expect( separators ).toHaveLength( 1 );
		expect(
			within( rootMenu )
				.getAllByRole( 'menuitem' )
				.map( ( item ) => item.textContent )
		).toEqual( [ 'Paragraph', 'More…', 'Styles', 'Patterns' ] );

		// Open More… submenu via click/hover.
		await user.click(
			within( rootMenu ).getByRole( 'menuitem', { name: 'More…' } )
		);
		const moreMenu = await screen.findByRole( 'menu', {
			name: 'More…',
		} );
		expect(
			within( moreMenu )
				.getAllByRole( 'menuitem' )
				.map( ( item ) => item.textContent )
		).toEqual( [ 'Columns', 'Group' ] );
	} );

	test( 'should render Styles submenu with labeled radio group and menuitemradio roles', async () => {
		setupStoreSelectors( {
			blocks: [
				{
					...headingBlock1,
					attributes: {
						...headingBlock1.attributes,
						className: 'is-style-outline',
					},
				},
			],
			possibleBlockTransformations: [
				{
					id: 'core/paragraph',
					name: 'core/paragraph',
					title: 'Paragraph',
					frecency: 1,
				},
			],
			styles: [
				{ name: 'default', label: 'Default', isDefault: true },
				{ name: 'outline', label: 'Outline' },
			],
		} );
		const user = userEvent.setup();
		render(
			<BlockSwitcher
				clientIds={ [ headingBlock1.clientId ] }
				label="Block Name"
			/>
		);

		await user.click(
			screen.getByRole( 'button', { name: 'Block Name' } )
		);
		const rootMenu = await screen.findByRole( 'menu', {
			name: 'Block Name',
		} );
		const stylesTrigger = within( rootMenu ).getByRole( 'menuitem', {
			name: 'Styles',
		} );
		act( () => {
			stylesTrigger.focus();
		} );
		await user.keyboard( '{ArrowRight}' );

		const stylesMenu = await screen.findByRole( 'menu', {
			name: 'Styles',
		} );
		const radioGroup = within( stylesMenu ).getByRole( 'group', {
			name: 'Styles',
		} );
		const radios = within( radioGroup ).getAllByRole( 'menuitemradio' );
		expect( radios.map( ( item ) => item.textContent ) ).toEqual( [
			'Default',
			'Outline',
		] );
		expect( radios[ 0 ] ).not.toBeChecked();
		expect( radios[ 1 ] ).toBeChecked();

		// Re-clicking the active style keeps it active and closes the menu.
		await user.click( radios[ 1 ] );
		expect( mockUpdateBlockAttributes ).toHaveBeenCalledWith(
			headingBlock1.clientId,
			{ className: 'is-style-outline' }
		);
		await waitFor( () =>
			expect(
				screen.queryByRole( 'menu', { name: 'Block Name' } )
			).not.toBeInTheDocument()
		);
	} );

	test( 'should render Patterns submenu as valid menu items and invoke replaceBlocks on click and keyboard Enter', async () => {
		setupStoreSelectors( {
			patterns: [
				{
					name: 'test/heading-pattern',
					title: 'Hero Heading',
					description: 'A sample heading pattern',
					blocks: [
						{
							...headingBlock1,
							innerBlocks: [],
							clientId: 'pattern-heading-1',
						},
					],
				},
				{
					name: 'test/banner-pattern',
					title: 'Banner Heading',
					description: 'A banner heading pattern',
					blocks: [
						{
							...headingBlock1,
							attributes: {
								...headingBlock1.attributes,
								align: 'wide',
							},
							innerBlocks: [],
							clientId: 'pattern-heading-2',
						},
					],
				},
			],
		} );
		const user = userEvent.setup();
		render(
			<BlockSwitcher
				clientIds={ [ headingBlock1.clientId ] }
				label="Block Name"
			/>
		);

		await user.click(
			screen.getByRole( 'button', { name: 'Block Name' } )
		);
		const rootMenu = await screen.findByRole( 'menu', {
			name: 'Block Name',
		} );
		const patternsTrigger = within( rootMenu ).getByRole( 'menuitem', {
			name: 'Patterns',
		} );
		act( () => {
			patternsTrigger.focus();
		} );
		await user.keyboard( '{ArrowRight}' );

		const patternsMenu = await screen.findByRole( 'menu', {
			name: 'Patterns',
		} );
		expect(
			within( patternsMenu ).queryByRole( 'listbox' )
		).not.toBeInTheDocument();
		expect(
			within( patternsMenu ).queryByRole( 'option' )
		).not.toBeInTheDocument();

		const patternsGroup = within( patternsMenu ).getByRole( 'group', {
			name: 'Patterns',
		} );
		const patternMenuItem = within( patternsGroup ).getByRole( 'menuitem', {
			name: 'Hero Heading',
		} );
		expect( patternMenuItem ).toHaveAccessibleName( 'Hero Heading' );
		expect( patternMenuItem ).toHaveAccessibleDescription(
			'A sample heading pattern'
		);

		await user.click( patternMenuItem );
		expect( mockReplaceBlocks ).toHaveBeenCalledTimes( 1 );
		expect( mockReplaceBlocks ).toHaveBeenCalledWith(
			[ headingBlock1.clientId ],
			expect.arrayContaining( [
				expect.objectContaining( { name: 'core/heading' } ),
			] )
		);
		await waitFor( () =>
			expect(
				screen.queryByRole( 'menu', { name: 'Block Name' } )
			).not.toBeInTheDocument()
		);

		// Verify keyboard navigation moves between pattern items before Enter selection.
		mockReplaceBlocks.mockClear();
		const toggle = screen.getByRole( 'button', { name: 'Block Name' } );
		act( () => {
			toggle.focus();
		} );
		await user.keyboard( '{ArrowDown}' );
		const reopenedMenu = await screen.findByRole( 'menu', {
			name: 'Block Name',
		} );
		const reopenedPatternsTrigger = within( reopenedMenu ).getByRole(
			'menuitem',
			{
				name: 'Patterns',
			}
		);
		act( () => {
			reopenedPatternsTrigger.focus();
		} );
		await user.keyboard( '{ArrowRight}' );

		const reopenedPatternsMenu = await screen.findByRole( 'menu', {
			name: 'Patterns',
		} );
		const firstKeyboardItem = within( reopenedPatternsMenu ).getByRole(
			'menuitem',
			{
				name: 'Hero Heading',
			}
		);
		const secondKeyboardItem = within( reopenedPatternsMenu ).getByRole(
			'menuitem',
			{
				name: 'Banner Heading',
			}
		);
		act( () => {
			firstKeyboardItem.focus();
		} );
		await user.keyboard( '{ArrowDown}' );
		expect( secondKeyboardItem ).toHaveFocus();
		await user.keyboard( '{Enter}' );

		expect( mockReplaceBlocks ).toHaveBeenCalledTimes( 1 );
		expect( mockReplaceBlocks ).toHaveBeenCalledWith(
			[ headingBlock1.clientId ],
			expect.arrayContaining( [
				expect.objectContaining( {
					name: 'core/heading',
					attributes: expect.objectContaining( { align: 'wide' } ),
				} ),
			] )
		);
		await waitFor( () =>
			expect(
				screen.queryByRole( 'menu', { name: 'Block Name' } )
			).not.toBeInTheDocument()
		);
	} );

	test( 'should not render connected block bindings text inside the menu', async () => {
		setupStoreSelectors( {
			blocks: [
				{
					...headingBlock1,
					attributes: {
						...headingBlock1.attributes,
						metadata: {
							bindings: {
								content: { source: 'core/post-meta' },
							},
						},
					},
				},
			],
			possibleBlockTransformations: [
				{
					id: 'core/paragraph',
					name: 'core/paragraph',
					title: 'Paragraph',
					frecency: 1,
				},
			],
		} );
		const user = userEvent.setup();
		render(
			<BlockSwitcher
				clientIds={ [ headingBlock1.clientId ] }
				label="Block Name"
			/>
		);

		await user.click(
			screen.getByRole( 'button', { name: 'Block Name' } )
		);
		const rootMenu = await screen.findByRole( 'menu', {
			name: 'Block Name',
		} );
		expect(
			within( rootMenu ).queryByText( 'This block is connected.' )
		).not.toBeInTheDocument();
		expect(
			within( rootMenu ).queryByText( 'These blocks are connected.' )
		).not.toBeInTheDocument();
	} );

	test( 'should support keyboard submenu navigation and Escape focus return', async () => {
		setupStoreSelectors( {
			possibleBlockTransformations: [
				{
					id: 'core/paragraph',
					name: 'core/paragraph',
					title: 'Paragraph',
					frecency: 1,
				},
				{
					id: 'core/columns',
					name: 'core/columns',
					title: 'Columns',
					frecency: 0.5,
				},
			],
		} );
		const user = userEvent.setup();
		render(
			<BlockSwitcher
				clientIds={ [ headingBlock1.clientId ] }
				label="Block Name"
			/>
		);

		const toggle = screen.getByRole( 'button', { name: 'Block Name' } );
		act( () => {
			toggle.focus();
		} );
		await user.keyboard( '{ArrowDown}' );

		const rootMenu = await screen.findByRole( 'menu', {
			name: 'Block Name',
		} );
		const moreTrigger = within( rootMenu ).getByRole( 'menuitem', {
			name: 'More…',
		} );
		act( () => {
			moreTrigger.focus();
		} );
		await user.keyboard( '{ArrowRight}' );

		const moreMenu = await screen.findByRole( 'menu', {
			name: 'More…',
		} );
		const columnsItem = within( moreMenu ).getByRole( 'menuitem', {
			name: 'Columns',
		} );
		expect( columnsItem ).toBeInTheDocument();
		await waitFor( () => expect( columnsItem ).toHaveFocus() );

		// ArrowLeft closes only the submenu.
		await user.keyboard( '{ArrowLeft}' );
		await waitFor( () =>
			expect(
				screen.queryByRole( 'menu', { name: 'More…' } )
			).not.toBeInTheDocument()
		);
		expect(
			screen.getByRole( 'menu', { name: 'Block Name' } )
		).toBeInTheDocument();

		// Escape closes the root menu and returns focus to the toggle.
		await user.keyboard( '{Escape}' );
		await waitFor( () =>
			expect(
				screen.queryByRole( 'menu', { name: 'Block Name' } )
			).not.toBeInTheDocument()
		);
		expect( toggle ).toHaveFocus();
	} );

	test( 'should suppress root hover preview popover when a submenu is open', async () => {
		setupStoreSelectors( {
			possibleBlockTransformations: [
				{
					id: 'core/paragraph',
					name: 'core/paragraph',
					title: 'Paragraph',
					frecency: 1,
				},
				{
					id: 'core/columns',
					name: 'core/columns',
					title: 'Columns',
					frecency: 0.5,
				},
			],
			styles: [
				{ name: 'default', label: 'Default', isDefault: true },
				{ name: 'outline', label: 'Outline' },
			],
		} );
		const user = userEvent.setup();
		render(
			<BlockSwitcher
				clientIds={ [ headingBlock1.clientId ] }
				label="Block Name"
			/>
		);

		await user.click(
			screen.getByRole( 'button', { name: 'Block Name' } )
		);
		const rootMenu = await screen.findByRole( 'menu', {
			name: 'Block Name',
		} );

		const paragraphItem = within( rootMenu ).getByRole( 'menuitem', {
			name: 'Paragraph',
		} );
		await user.hover( paragraphItem );
		await waitFor( () =>
			expect( screen.getByTestId( 'block-preview' ) ).toHaveAttribute(
				'data-blocks',
				'core/paragraph'
			)
		);

		// Opening a submenu suppresses the root Paragraph PreviewBlockPopover (The Styles submenu may show its own preview for the focused style.)
		const stylesTrigger = within( rootMenu ).getByRole( 'menuitem', {
			name: 'Styles',
		} );
		act( () => {
			stylesTrigger.focus();
		} );
		await user.keyboard( '{ArrowRight}' );
		const stylesMenu = await screen.findByRole( 'menu', {
			name: 'Styles',
		} );
		const defaultStyleItem = within( stylesMenu ).getByRole(
			'menuitemradio',
			{ name: 'Default' }
		);
		await waitFor( () => expect( defaultStyleItem ).toHaveFocus() );
		await waitFor( () => {
			const paragraphPreviews = screen
				.queryAllByTestId( 'block-preview' )
				.filter(
					( el ) =>
						el.getAttribute( 'data-blocks' ) === 'core/paragraph'
				);
			expect( paragraphPreviews ).toHaveLength( 0 );
		} );

		// Closing the submenu allows the root PreviewBlockPopover to reappear.
		await user.keyboard( '{ArrowLeft}' );
		await waitFor( () =>
			expect(
				screen.queryByRole( 'menu', { name: 'Styles' } )
			).not.toBeInTheDocument()
		);
		// Move pointer off and back onto Paragraph (keyboard nav left virtual cursor on it).
		await user.unhover( paragraphItem );
		await user.hover( paragraphItem );
		await waitFor( () =>
			expect( screen.getByTestId( 'block-preview' ) ).toHaveAttribute(
				'data-blocks',
				'core/paragraph'
			)
		);
	} );

	test( 'should not render a dangling separator when raw patterns do not match selected blocks', async () => {
		setupStoreSelectors( {
			possibleBlockTransformations: [
				{
					id: 'core/paragraph',
					name: 'core/paragraph',
					title: 'Paragraph',
					frecency: 1,
				},
			],
			patterns: [
				{
					name: 'test/non-matching-pattern',
					title: 'Paragraph Only Pattern',
					blocks: [
						{
							name: 'core/paragraph',
							attributes: { content: 'Not a heading' },
							innerBlocks: [],
							isValid: true,
							clientId: 'pat-paragraph-1',
						},
					],
				},
			],
		} );
		const user = userEvent.setup();
		render(
			<BlockSwitcher
				clientIds={ [ headingBlock1.clientId ] }
				label="Block Name"
			/>
		);

		await user.click(
			screen.getByRole( 'button', { name: 'Block Name' } )
		);
		const rootMenu = await screen.findByRole( 'menu', {
			name: 'Block Name',
		} );
		expect(
			within( rootMenu ).queryByRole( 'separator' )
		).not.toBeInTheDocument();
		expect(
			within( rootMenu ).queryByRole( 'menuitem', { name: 'Patterns' } )
		).not.toBeInTheDocument();
		expect(
			within( rootMenu ).getByRole( 'menuitem', { name: 'Paragraph' } )
		).toBeInTheDocument();
	} );
} );
