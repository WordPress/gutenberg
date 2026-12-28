import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { cdp, userEvent } from 'vitest/browser';
import { createRef } from '@wordpress/element';
import * as Combobox from '../index';
import * as Tooltip from '../../../../tooltip';
import { useEnableWpCompatOverlaySlot } from '../../../../utils/use-enable-wp-compat-overlay-slot';

const ITEMS = [
	{ id: '1', value: 'Item 1' },
	{ id: '2', value: 'Item 2' },
	{ id: '3', value: 'Item 3' },
];

type Item = ( typeof ITEMS )[ number ];

type FrameTree = {
	frame: { id: string; url: string };
	childFrames?: FrameTree[];
};

type AXNode = {
	nodeId: string;
	ignored: boolean;
	role?: { value: string };
	childIds?: string[];
};

function findFrameId( tree: FrameTree, url: string ): string | undefined {
	if ( tree.frame.url === url ) {
		return tree.frame.id;
	}
	for ( const child of tree.childFrames ?? [] ) {
		const id = findFrameId( child, url );
		if ( id ) {
			return id;
		}
	}
	return undefined;
}

async function getAccessibleChildRoles( role: string ) {
	// The Playwright provider adds `send`, which the shared test types lack.
	const session = cdp() as unknown as {
		send: ( method: string, params?: object ) => Promise< unknown >;
	};
	const { frameTree } = ( await session.send( 'Page.getFrameTree' ) ) as {
		frameTree: FrameTree;
	};
	// The test runs in an iframe, which has its own tree.
	const { nodes } = ( await session.send( 'Accessibility.getFullAXTree', {
		frameId: findFrameId( frameTree, window.location.href ),
	} ) ) as { nodes: AXNode[] };
	const nodesById = new Map( nodes.map( ( node ) => [ node.nodeId, node ] ) );
	const getChildren = ( node: AXNode ): AXNode[] =>
		( node.childIds ?? [] ).flatMap( ( id ) => {
			const child = nodesById.get( id );
			if ( ! child ) {
				return [];
			}
			return child.ignored ? getChildren( child ) : [ child ];
		} );
	const parent = nodes.find(
		( node ) => ! node.ignored && node.role?.value === role
	);

	return parent
		? getChildren( parent ).map( ( node ) => node.role?.value )
		: [];
}

function renderDisabledMultiSelect( disabled: boolean ) {
	return render(
		<Tooltip.Provider delay={ 0 }>
			<Combobox.Root< Item, true >
				items={ ITEMS }
				multiple
				disabled={ disabled }
				defaultValue={ [ ITEMS[ 0 ] ] }
			>
				<Combobox.Chips>
					<Combobox.Value>
						{ ( value: Item[] ) => (
							<>
								{ value.map( ( item ) => (
									<Combobox.ChipWithRemove key={ item.id }>
										{ item.value }
									</Combobox.ChipWithRemove>
								) ) }
								<Combobox.Clear />
							</>
						) }
					</Combobox.Value>
				</Combobox.Chips>
				<Combobox.Popup>
					<Combobox.List>
						<Combobox.ListBody>
							<Combobox.Collection>
								{ ( item ) => (
									<Combobox.Item
										key={ item.id }
										value={ item }
									>
										<Combobox.ItemLabel>
											{ item.value }
										</Combobox.ItemLabel>
									</Combobox.Item>
								) }
							</Combobox.Collection>
						</Combobox.ListBody>
					</Combobox.List>
				</Combobox.Popup>
			</Combobox.Root>
		</Tooltip.Provider>
	);
}

describe( 'Combobox', () => {
	it( 'forwards ref', async () => {
		const user = userEvent;
		const triggerRef = createRef< HTMLButtonElement >();
		const popupRef = createRef< HTMLDivElement >();
		const positionerRef = createRef< HTMLDivElement >();
		const inputGroupRef = createRef< HTMLDivElement >();
		const inputRef = createRef< HTMLInputElement >();
		const listRef = createRef< HTMLDivElement >();
		const listBodyRef = createRef< HTMLDivElement >();
		const separatorRef = createRef< HTMLDivElement >();
		const listFooterRef = createRef< HTMLDivElement >();
		const itemRef = createRef< HTMLDivElement >();
		const chipsRef = createRef< HTMLDivElement >();
		const chipWithRemoveRef = createRef< HTMLDivElement >();
		const clearRef = createRef< HTMLButtonElement >();
		const emptyRef = createRef< HTMLDivElement >();
		const statusRef = createRef< HTMLDivElement >();

		await render(
			<Combobox.Root items={ ITEMS } defaultValue={ ITEMS[ 0 ] }>
				<Combobox.Trigger ref={ triggerRef } />
				<Combobox.Popup
					ref={ popupRef }
					positioner={ <Combobox.Positioner ref={ positionerRef } /> }
				>
					<Combobox.InputGroup ref={ inputGroupRef }>
						<Combobox.Input ref={ inputRef } placeholder="Search" />
					</Combobox.InputGroup>
					<Combobox.Value>
						<Combobox.Chips ref={ chipsRef }>
							<Combobox.ChipWithRemove
								ref={ chipWithRemoveRef }
							></Combobox.ChipWithRemove>
							<Combobox.Clear ref={ clearRef } />
						</Combobox.Chips>
					</Combobox.Value>
					<Combobox.Status ref={ statusRef }>
						Loading...
					</Combobox.Status>
					<Combobox.Empty ref={ emptyRef }>
						No results found.
					</Combobox.Empty>
					<Combobox.List ref={ listRef }>
						<Combobox.ListBody ref={ listBodyRef }>
							<Combobox.Collection>
								{ ( item ) => (
									<Combobox.Item
										key={ item.id }
										ref={
											item.id === '1'
												? itemRef
												: undefined
										}
										value={ item }
									>
										<Combobox.ItemLabel>
											{ item.value }
										</Combobox.ItemLabel>
									</Combobox.Item>
								) }
							</Combobox.Collection>
						</Combobox.ListBody>
						<Combobox.Separator ref={ separatorRef } />
						<Combobox.ListFooter ref={ listFooterRef } />
					</Combobox.List>
				</Combobox.Popup>
			</Combobox.Root>
		);

		// Test trigger ref before interaction
		expect( triggerRef.current ).toBeInstanceOf( HTMLButtonElement );

		// Click on the trigger to open the combobox popup
		await user.click( triggerRef.current! );

		// Now test that the popup and its child component refs are also available
		await waitFor( () => {
			expect( popupRef.current ).toBeInstanceOf( HTMLDivElement );
		} );
		expect( positionerRef.current ).toBeInstanceOf( HTMLDivElement );
		expect( inputGroupRef.current ).toBeInstanceOf( HTMLDivElement );
		expect( inputRef.current ).toBeInstanceOf( HTMLInputElement );
		expect( listRef.current ).toBeInstanceOf( HTMLDivElement );
		expect( listBodyRef.current ).toBeInstanceOf( HTMLDivElement );
		expect( separatorRef.current ).toBeInstanceOf( HTMLDivElement );
		expect( listFooterRef.current ).toBeInstanceOf( HTMLDivElement );
		expect( itemRef.current ).toBeInstanceOf( HTMLDivElement );
		expect( chipsRef.current ).toBeInstanceOf( HTMLDivElement );
		expect( chipWithRemoveRef.current ).toBeInstanceOf( HTMLDivElement );
		expect( clearRef.current ).toBeInstanceOf( HTMLButtonElement );
		expect( emptyRef.current ).toBeInstanceOf( HTMLDivElement );
		expect( statusRef.current ).toBeInstanceOf( HTMLDivElement );
	} );

	it( 'uses a custom positioner', async () => {
		const user = userEvent;

		await render(
			<Combobox.Root items={ ITEMS }>
				<Combobox.Trigger />
				<Combobox.Popup
					positioner={
						<Combobox.Positioner data-testid="custom-positioner" />
					}
				>
					<Combobox.List>
						<Combobox.ListBody>
							<Combobox.Collection>
								{ ( item ) => (
									<Combobox.Item
										key={ item.id }
										value={ item }
									>
										<Combobox.ItemLabel>
											{ item.value }
										</Combobox.ItemLabel>
									</Combobox.Item>
								) }
							</Combobox.Collection>
						</Combobox.ListBody>
					</Combobox.List>
				</Combobox.Popup>
			</Combobox.Root>
		);

		await user.click( screen.getByRole( 'combobox' ) );

		const item = await screen.findByRole( 'option', {
			name: 'Item 1',
		} );
		expect( screen.getByTestId( 'custom-positioner' ) ).toContainElement(
			item
		);
	} );

	it( 'uses a custom tooltip label for chip remove buttons', async () => {
		const user = userEvent;

		await render(
			<Tooltip.Provider delay={ 0 }>
				<Combobox.Root< Item, true >
					items={ ITEMS }
					multiple
					defaultValue={ [ ITEMS[ 0 ] ] }
				>
					<Combobox.Chips>
						<Combobox.Value>
							{ ( value: Item[] ) => (
								<>
									{ value.map( ( item ) => (
										<Combobox.ChipWithRemove
											key={ item.id }
											removeLabel="Delete"
										>
											{ item.value }
										</Combobox.ChipWithRemove>
									) ) }
								</>
							) }
						</Combobox.Value>
					</Combobox.Chips>
				</Combobox.Root>
			</Tooltip.Provider>
		);

		await user.hover(
			screen.getByLabelText( 'Delete', {
				selector: 'button',
			} )
		);

		await expect.element( screen.getByText( 'Delete' ) ).toBeVisible();
	} );

	it( 'allows selecting items when Empty is rendered after List', async () => {
		const user = userEvent;
		const onValueChange = vi.fn();

		await render(
			<Combobox.Root
				items={ ITEMS }
				defaultValue={ ITEMS[ 0 ] }
				onValueChange={ onValueChange }
			>
				<Combobox.Trigger />
				<Combobox.Popup>
					<Combobox.Input placeholder="Search" />
					<Combobox.List>
						<Combobox.ListBody>
							<Combobox.Collection>
								{ ( item ) => (
									<Combobox.Item
										key={ item.id }
										value={ item }
									>
										<Combobox.ItemLabel>
											{ item.value }
										</Combobox.ItemLabel>
									</Combobox.Item>
								) }
							</Combobox.Collection>
						</Combobox.ListBody>
					</Combobox.List>
					<Combobox.Empty>No results found.</Combobox.Empty>
				</Combobox.Popup>
			</Combobox.Root>
		);

		await user.click( screen.getByRole( 'combobox' ) );
		await waitFor( () => {
			expect( screen.getByText( 'Item 2' ) ).toBeVisible();
		} );
		await user.click( screen.getByText( 'Item 2' ) );

		expect( onValueChange ).toHaveBeenCalledWith(
			ITEMS[ 1 ],
			expect.anything()
		);
	} );

	it( 'keeps a scrolling inline list out of the Tab order', async () => {
		const user = userEvent;

		await render(
			<>
				<Combobox.Root items={ ITEMS } inline open>
					<Combobox.Input aria-label="Search" />
					<Combobox.List style={ { maxHeight: 40 } }>
						<Combobox.ListBody>
							<Combobox.Collection>
								{ ( item ) => (
									<Combobox.Item
										key={ item.id }
										value={ item }
									>
										<Combobox.ItemLabel>
											{ item.value }
										</Combobox.ItemLabel>
									</Combobox.Item>
								) }
							</Combobox.Collection>
						</Combobox.ListBody>
					</Combobox.List>
				</Combobox.Root>
				<button>After</button>
			</>
		);

		await user.click( screen.getByRole( 'combobox', { name: 'Search' } ) );
		await user.keyboard( '{Tab}' );

		expect( screen.getByRole( 'button', { name: 'After' } ) ).toHaveFocus();
	} );

	it( 'keeps the selected item clear of a tall footer when the popup opens', async () => {
		const user = userEvent;

		await render(
			<Combobox.Root items={ ITEMS } defaultValue={ ITEMS[ 1 ] }>
				<Combobox.Input aria-label="Search" />
				<Combobox.Popup>
					<Combobox.List style={ { maxHeight: 100 } }>
						<Combobox.ListBody>
							<Combobox.Collection>
								{ ( item: Item ) => (
									<Combobox.Item
										key={ item.id }
										value={ item }
										style={ { height: 40 } }
									>
										<Combobox.ItemLabel>
											{ item.value }
										</Combobox.ItemLabel>
									</Combobox.Item>
								) }
							</Combobox.Collection>
						</Combobox.ListBody>
						<Combobox.ListFooter
							data-testid="footer"
							style={ { height: 60 } }
						/>
					</Combobox.List>
				</Combobox.Popup>
			</Combobox.Root>
		);

		await user.click( screen.getByRole( 'combobox', { name: 'Search' } ) );

		const selectedItem = await screen.findByRole( 'option', {
			selected: true,
		} );
		await waitFor( () =>
			expect(
				selectedItem.getBoundingClientRect().bottom
			).toBeLessThanOrEqual(
				screen.getByTestId( 'footer' ).getBoundingClientRect().top
			)
		);
	} );

	it( 'exposes the options of a scrolling list as children of the listbox', async () => {
		const creatableItem = { id: 'create', value: 'Create new item' };

		await render(
			<Combobox.Root items={ [ ...ITEMS, creatableItem ] } inline open>
				<Combobox.Input aria-label="Search" />
				<Combobox.List style={ { maxHeight: 40 } }>
					<Combobox.ListBody>
						<Combobox.Collection>
							{ ( item: Item ) =>
								item !== creatableItem && (
									<Combobox.Item
										key={ item.id }
										value={ item }
									>
										<Combobox.ItemLabel>
											{ item.value }
										</Combobox.ItemLabel>
									</Combobox.Item>
								)
							}
						</Combobox.Collection>
					</Combobox.ListBody>
					<Combobox.ListFooter>
						<Combobox.Item
							variant="creatable"
							value={ creatableItem }
						>
							<Combobox.ItemLabel>
								{ creatableItem.value }
							</Combobox.ItemLabel>
						</Combobox.Item>
					</Combobox.ListFooter>
				</Combobox.List>
			</Combobox.Root>
		);

		expect( await getAccessibleChildRoles( 'listbox' ) ).toEqual( [
			'option',
			'option',
			'option',
			'option',
		] );
	} );

	describe( 'portal', () => {
		it( 'should render inside the portal container when a custom target is provided', async () => {
			const user = userEvent;
			const containerRef = createRef< HTMLDivElement >();

			await render(
				<div data-testid="wrapper">
					<Combobox.Root items={ ITEMS }>
						<Combobox.Trigger />
						<div
							ref={ containerRef }
							data-testid="custom-container"
						/>
						<Combobox.Popup
							portal={
								<Combobox.Portal container={ containerRef } />
							}
						>
							<Combobox.List>
								<Combobox.ListBody>
									<Combobox.Collection>
										{ ( item ) => (
											<Combobox.Item
												key={ item.id }
												value={ item }
											>
												<Combobox.ItemLabel>
													{ item.value }
												</Combobox.ItemLabel>
											</Combobox.Item>
										) }
									</Combobox.Collection>
								</Combobox.ListBody>
							</Combobox.List>
						</Combobox.Popup>
					</Combobox.Root>
				</div>
			);

			await user.click( screen.getByRole( 'combobox' ) );

			const item = await screen.findByRole( 'option', {
				name: 'Item 1',
			} );
			await expect.element( item ).toBeVisible();

			expect( screen.getByTestId( 'custom-container' ) ).toContainElement(
				item
			);
		} );

		it( 'should render with a portal by default', async () => {
			const user = userEvent;

			await render(
				<div data-testid="wrapper">
					<Combobox.Root items={ ITEMS }>
						<Combobox.Trigger />
						<Combobox.Popup>
							<Combobox.List>
								<Combobox.ListBody>
									<Combobox.Collection>
										{ ( item ) => (
											<Combobox.Item
												key={ item.id }
												value={ item }
											>
												<Combobox.ItemLabel>
													{ item.value }
												</Combobox.ItemLabel>
											</Combobox.Item>
										) }
									</Combobox.Collection>
								</Combobox.ListBody>
							</Combobox.List>
						</Combobox.Popup>
					</Combobox.Root>
				</div>
			);

			await user.click( screen.getByRole( 'combobox' ) );

			const item = await screen.findByRole( 'option', {
				name: 'Item 1',
			} );
			await expect.element( item ).toBeVisible();

			expect( screen.getByTestId( 'wrapper' ) ).not.toContainElement(
				item
			);
		} );
	} );

	// Slot is identified by a data attribute, not a user-facing role/text.
	/* eslint-disable testing-library/no-node-access */
	describe( 'wp compat overlay slot', () => {
		const SLOT_SELECTOR = '[data-wp-compat-overlay-slot]';

		// Exercises the public opt-in path rather than poking the flag.
		function WithSlotEnabled( { children }: { children: ReactNode } ) {
			useEnableWpCompatOverlaySlot();
			return <>{ children }</>;
		}

		afterEach( () => {
			// The hook is one-way at runtime; reset explicitly between tests.
			delete ( window as { __wpUiCompatOverlaySlotEnabled?: boolean } )
				.__wpUiCompatOverlaySlotEnabled;
			document
				.querySelectorAll( SLOT_SELECTOR )
				.forEach( ( el ) => el.remove() );
		} );

		it( 'portals the popup into the slot when the consumer opts in', async () => {
			const user = userEvent;

			await render(
				<WithSlotEnabled>
					<Combobox.Root items={ ITEMS }>
						<Combobox.Trigger />
						<Combobox.Popup>
							<Combobox.List>
								<Combobox.ListBody>
									<Combobox.Collection>
										{ ( item ) => (
											<Combobox.Item
												key={ item.id }
												value={ item }
											>
												<Combobox.ItemLabel>
													{ item.value }
												</Combobox.ItemLabel>
											</Combobox.Item>
										) }
									</Combobox.Collection>
								</Combobox.ListBody>
							</Combobox.List>
						</Combobox.Popup>
					</Combobox.Root>
				</WithSlotEnabled>
			);

			await user.click( screen.getByRole( 'combobox' ) );

			const item = await screen.findByRole( 'option', {
				name: 'Item 1',
			} );
			await expect.element( item ).toBeVisible();

			const slot = document.querySelector( SLOT_SELECTOR );
			expect( slot ).not.toBeNull();
			expect( slot ).toContainElement( item );
		} );

		it( 'does not create a slot when the consumer has not opted in (dormant default)', async () => {
			const user = userEvent;

			await render(
				<Combobox.Root items={ ITEMS }>
					<Combobox.Trigger />
					<Combobox.Popup>
						<Combobox.List>
							<Combobox.ListBody>
								<Combobox.Collection>
									{ ( item ) => (
										<Combobox.Item
											key={ item.id }
											value={ item }
										>
											<Combobox.ItemLabel>
												{ item.value }
											</Combobox.ItemLabel>
										</Combobox.Item>
									) }
								</Combobox.Collection>
							</Combobox.ListBody>
						</Combobox.List>
					</Combobox.Popup>
				</Combobox.Root>
			);

			await user.click( screen.getByRole( 'combobox' ) );

			const item = await screen.findByRole( 'option', {
				name: 'Item 1',
			} );
			await expect.element( item ).toBeVisible();

			expect( document.querySelector( SLOT_SELECTOR ) ).toBeNull();
		} );

		it( 'lets a caller-supplied portal container override the slot', async () => {
			const user = userEvent;
			const containerRef = createRef< HTMLDivElement >();

			await render(
				<WithSlotEnabled>
					<Combobox.Root items={ ITEMS }>
						<Combobox.Trigger />
						<div
							ref={ containerRef }
							data-testid="custom-container"
						/>
						<Combobox.Popup
							portal={
								<Combobox.Portal container={ containerRef } />
							}
						>
							<Combobox.List>
								<Combobox.ListBody>
									<Combobox.Collection>
										{ ( item ) => (
											<Combobox.Item
												key={ item.id }
												value={ item }
											>
												<Combobox.ItemLabel>
													{ item.value }
												</Combobox.ItemLabel>
											</Combobox.Item>
										) }
									</Combobox.Collection>
								</Combobox.ListBody>
							</Combobox.List>
						</Combobox.Popup>
					</Combobox.Root>
				</WithSlotEnabled>
			);

			await user.click( screen.getByRole( 'combobox' ) );

			const item = await screen.findByRole( 'option', {
				name: 'Item 1',
			} );
			await expect.element( item ).toBeVisible();
			expect( screen.getByTestId( 'custom-container' ) ).toContainElement(
				item
			);
		} );
	} );
	/* eslint-enable testing-library/no-node-access */

	describe( 'grouped items', () => {
		const GROUPED_ITEMS = [
			{
				label: 'Group 1',
				items: [
					{ id: '1', value: 'Item 1' },
					{ id: '2', value: 'Item 2' },
				],
			},
			{
				label: 'Group 2',
				items: [ { id: '3', value: 'Item 3' } ],
			},
		];

		it( 'forwards refs', async () => {
			const user = userEvent;
			const groupRef = createRef< HTMLDivElement >();
			const groupLabelRef = createRef< HTMLDivElement >();

			await render(
				<Combobox.Root items={ GROUPED_ITEMS }>
					<Combobox.Trigger />
					<Combobox.Popup>
						<Combobox.Input placeholder="Search" />
						<Combobox.List>
							<Combobox.ListBody>
								<Combobox.Collection>
									{ ( group ) => (
										<Combobox.Group
											key={ group.label }
											ref={
												group.label === 'Group 1'
													? groupRef
													: undefined
											}
											items={ group.items }
										>
											<Combobox.GroupLabel
												ref={
													group.label === 'Group 1'
														? groupLabelRef
														: undefined
												}
											>
												{ group.label }
											</Combobox.GroupLabel>
											<Combobox.Collection>
												{ ( item ) => (
													<Combobox.Item
														key={ item.id }
														value={ item }
													>
														<Combobox.ItemLabel>
															{ item.value }
														</Combobox.ItemLabel>
													</Combobox.Item>
												) }
											</Combobox.Collection>
										</Combobox.Group>
									) }
								</Combobox.Collection>
							</Combobox.ListBody>
						</Combobox.List>
					</Combobox.Popup>
				</Combobox.Root>
			);

			await user.click( screen.getByRole( 'combobox' ) );

			await waitFor( () => {
				expect( groupRef.current ).toBeInstanceOf( HTMLDivElement );
			} );
			expect( groupLabelRef.current ).toBeInstanceOf( HTMLDivElement );
		} );
	} );

	describe( 'when disabled', () => {
		it( 'does not show the chip remove tooltip when disabled', async () => {
			await renderDisabledMultiSelect( true );
			await userEvent.hover(
				screen.getByLabelText( 'Remove', { selector: 'button' } )
			);

			expect( screen.queryByText( 'Remove' ) ).not.toBeInTheDocument();
		} );

		it( 'shows the chip remove tooltip when enabled', async () => {
			await renderDisabledMultiSelect( false );
			await userEvent.hover(
				screen.getByLabelText( 'Remove', { selector: 'button' } )
			);

			await expect.element( screen.getByText( 'Remove' ) ).toBeVisible();
		} );

		it( 'does not show the clear tooltip when disabled', async () => {
			await renderDisabledMultiSelect( true );
			await userEvent.hover(
				screen.getByLabelText( 'Clear', { selector: 'button' } )
			);

			expect( screen.queryByText( 'Clear' ) ).not.toBeInTheDocument();
		} );

		it( 'shows the clear tooltip when enabled', async () => {
			await renderDisabledMultiSelect( false );
			await userEvent.hover(
				screen.getByLabelText( 'Clear', { selector: 'button' } )
			);

			await expect.element( screen.getByText( 'Clear' ) ).toBeVisible();
		} );
	} );
} );
