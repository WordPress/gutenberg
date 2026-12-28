import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { createRef } from '@wordpress/element';
import '@wordpress/theme/design-tokens.css';
import * as Autocomplete from '../index';
import * as Tooltip from '../../../../tooltip';
import { useEnableWpCompatOverlaySlot } from '../../../../utils/use-enable-wp-compat-overlay-slot';

const ITEMS = [
	{ id: '1', value: 'Item 1' },
	{ id: '2', value: 'Item 2' },
	{ id: '3', value: 'Item 3' },
];

function renderDisabledAutocompleteWithClear( disabled: boolean ) {
	return render(
		<Tooltip.Provider delay={ 0 }>
			<Autocomplete.Root
				items={ ITEMS }
				disabled={ disabled }
				defaultValue="Item 1"
			>
				<Autocomplete.Input placeholder="Search" />
				<Autocomplete.Clear />
			</Autocomplete.Root>
		</Tooltip.Provider>
	);
}

function getTextRect( element: HTMLElement ) {
	const range = document.createRange();
	range.selectNodeContents( element );
	return range.getBoundingClientRect();
}

describe( 'Autocomplete', () => {
	it( 'keeps the item description out of the input after selection', async () => {
		await render(
			<Autocomplete.Root items={ [ 'Apple' ] }>
				<Autocomplete.Input aria-label="Fruit" />
				<Autocomplete.Popup>
					<Autocomplete.List>
						<Autocomplete.Item value="Apple">
							<Autocomplete.ItemLabel>
								Apple
							</Autocomplete.ItemLabel>
							<Autocomplete.ItemDescription>
								Fresh fruit.
							</Autocomplete.ItemDescription>
						</Autocomplete.Item>
					</Autocomplete.List>
				</Autocomplete.Popup>
			</Autocomplete.Root>
		);

		const input = screen.getByRole( 'combobox', { name: 'Fruit' } );
		await userEvent.type( input, 'App' );
		const option = await screen.findByRole( 'option', { name: 'Apple' } );
		expect( option ).toHaveAccessibleDescription( 'Fresh fruit.' );

		await userEvent.click( option );
		expect( input ).toHaveValue( 'Apple' );
	} );

	it( 'forwards ref', async () => {
		const user = userEvent;
		const inputGroupRef = createRef< HTMLDivElement >();
		const inputRef = createRef< HTMLInputElement >();
		const popupRef = createRef< HTMLDivElement >();
		const listRef = createRef< HTMLDivElement >();
		const listBodyRef = createRef< HTMLDivElement >();
		const separatorRef = createRef< HTMLDivElement >();
		const itemRef = createRef< HTMLDivElement >();
		const clearRef = createRef< HTMLButtonElement >();
		const emptyRef = createRef< HTMLDivElement >();
		const statusRef = createRef< HTMLDivElement >();

		await render(
			<Autocomplete.Root items={ ITEMS }>
				<Autocomplete.InputGroup ref={ inputGroupRef }>
					<Autocomplete.Input ref={ inputRef } placeholder="Search" />
				</Autocomplete.InputGroup>
				<Autocomplete.Popup ref={ popupRef }>
					<Autocomplete.Status ref={ statusRef }>
						Loading...
					</Autocomplete.Status>
					<Autocomplete.Empty ref={ emptyRef }>
						No results found.
					</Autocomplete.Empty>
					<Autocomplete.List ref={ listRef }>
						<Autocomplete.ListBody ref={ listBodyRef }>
							<Autocomplete.Collection>
								{ ( item ) => (
									<Autocomplete.Item
										key={ item.id }
										ref={
											item.id === '1'
												? itemRef
												: undefined
										}
										value={ item }
									>
										<Autocomplete.ItemLabel>
											{ item.value }
										</Autocomplete.ItemLabel>
									</Autocomplete.Item>
								) }
							</Autocomplete.Collection>
						</Autocomplete.ListBody>
					</Autocomplete.List>
					<Autocomplete.Separator ref={ separatorRef } />
					<Autocomplete.Clear ref={ clearRef } />
				</Autocomplete.Popup>
			</Autocomplete.Root>
		);

		expect( inputGroupRef.current ).toBeInstanceOf( HTMLDivElement );
		expect( inputRef.current ).toBeInstanceOf( HTMLInputElement );

		await user.type( inputRef.current!, 'Item' );

		await waitFor( () => {
			expect( popupRef.current ).toBeInstanceOf( HTMLDivElement );
		} );
		expect( listRef.current ).toBeInstanceOf( HTMLDivElement );
		expect( listBodyRef.current ).toBeInstanceOf( HTMLDivElement );
		expect( separatorRef.current ).toBeInstanceOf( HTMLDivElement );
		expect( itemRef.current ).toBeInstanceOf( HTMLDivElement );
		expect( clearRef.current ).toBeInstanceOf( HTMLButtonElement );
		expect( emptyRef.current ).toBeInstanceOf( HTMLDivElement );
		expect( statusRef.current ).toBeInstanceOf( HTMLDivElement );
	} );

	describe( 'portal', () => {
		it( 'should render inside the portal container when a custom target is provided', async () => {
			const user = userEvent;
			const containerRef = createRef< HTMLDivElement >();

			await render(
				<div data-testid="wrapper">
					<Autocomplete.Root items={ ITEMS }>
						<Autocomplete.Input placeholder="Search" />
						<div
							ref={ containerRef }
							data-testid="custom-container"
						/>
						<Autocomplete.Popup
							portal={
								<Autocomplete.Portal
									container={ containerRef }
								/>
							}
						>
							<Autocomplete.List>
								<Autocomplete.ListBody>
									<Autocomplete.Collection>
										{ ( item ) => (
											<Autocomplete.Item
												key={ item.id }
												value={ item }
											>
												<Autocomplete.ItemLabel>
													{ item.value }
												</Autocomplete.ItemLabel>
											</Autocomplete.Item>
										) }
									</Autocomplete.Collection>
								</Autocomplete.ListBody>
							</Autocomplete.List>
						</Autocomplete.Popup>
					</Autocomplete.Root>
				</div>
			);

			await user.type( screen.getByRole( 'combobox' ), 'Item 1' );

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
					<Autocomplete.Root items={ ITEMS }>
						<Autocomplete.Input placeholder="Search" />
						<Autocomplete.Popup>
							<Autocomplete.List>
								<Autocomplete.ListBody>
									<Autocomplete.Collection>
										{ ( item ) => (
											<Autocomplete.Item
												key={ item.id }
												value={ item }
											>
												<Autocomplete.ItemLabel>
													{ item.value }
												</Autocomplete.ItemLabel>
											</Autocomplete.Item>
										) }
									</Autocomplete.Collection>
								</Autocomplete.ListBody>
							</Autocomplete.List>
						</Autocomplete.Popup>
					</Autocomplete.Root>
				</div>
			);

			await user.type( screen.getByRole( 'combobox' ), 'Item 1' );

			const item = await screen.findByRole( 'option', {
				name: 'Item 1',
			} );
			await expect.element( item ).toBeVisible();

			expect( screen.getByTestId( 'wrapper' ) ).not.toContainElement(
				item
			);
		} );
	} );

	describe( 'positioner', () => {
		it( 'should render the custom positioner element wrapping the popup content', async () => {
			const user = userEvent;

			await render(
				<Autocomplete.Root items={ ITEMS }>
					<Autocomplete.Input placeholder="Search" />
					<Autocomplete.Popup
						positioner={
							<Autocomplete.Positioner data-testid="custom-positioner" />
						}
					>
						<Autocomplete.List>
							<Autocomplete.ListBody>
								<Autocomplete.Collection>
									{ ( item ) => (
										<Autocomplete.Item
											key={ item.id }
											value={ item }
										>
											<Autocomplete.ItemLabel>
												{ item.value }
											</Autocomplete.ItemLabel>
										</Autocomplete.Item>
									) }
								</Autocomplete.Collection>
							</Autocomplete.ListBody>
						</Autocomplete.List>
					</Autocomplete.Popup>
				</Autocomplete.Root>
			);

			await user.type( screen.getByRole( 'combobox' ), 'Item 1' );

			const item = await screen.findByRole( 'option', {
				name: 'Item 1',
			} );
			const positioner = screen.getByTestId( 'custom-positioner' );

			expect( positioner ).toContainElement( item );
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
					<Autocomplete.Root items={ ITEMS }>
						<Autocomplete.Input placeholder="Search" />
						<Autocomplete.Popup>
							<Autocomplete.List>
								<Autocomplete.ListBody>
									<Autocomplete.Collection>
										{ ( item ) => (
											<Autocomplete.Item
												key={ item.id }
												value={ item }
											>
												<Autocomplete.ItemLabel>
													{ item.value }
												</Autocomplete.ItemLabel>
											</Autocomplete.Item>
										) }
									</Autocomplete.Collection>
								</Autocomplete.ListBody>
							</Autocomplete.List>
						</Autocomplete.Popup>
					</Autocomplete.Root>
				</WithSlotEnabled>
			);

			await user.type( screen.getByRole( 'combobox' ), 'Item 1' );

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
				<Autocomplete.Root items={ ITEMS }>
					<Autocomplete.Input placeholder="Search" />
					<Autocomplete.Popup>
						<Autocomplete.List>
							<Autocomplete.ListBody>
								<Autocomplete.Collection>
									{ ( item ) => (
										<Autocomplete.Item
											key={ item.id }
											value={ item }
										>
											<Autocomplete.ItemLabel>
												{ item.value }
											</Autocomplete.ItemLabel>
										</Autocomplete.Item>
									) }
								</Autocomplete.Collection>
							</Autocomplete.ListBody>
						</Autocomplete.List>
					</Autocomplete.Popup>
				</Autocomplete.Root>
			);

			await user.type( screen.getByRole( 'combobox' ), 'Item 1' );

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
					<Autocomplete.Root items={ ITEMS }>
						<Autocomplete.Input placeholder="Search" />
						<div
							ref={ containerRef }
							data-testid="custom-container"
						/>
						<Autocomplete.Popup
							portal={
								<Autocomplete.Portal
									container={ containerRef }
								/>
							}
						>
							<Autocomplete.List>
								<Autocomplete.ListBody>
									<Autocomplete.Collection>
										{ ( item ) => (
											<Autocomplete.Item
												key={ item.id }
												value={ item }
											>
												<Autocomplete.ItemLabel>
													{ item.value }
												</Autocomplete.ItemLabel>
											</Autocomplete.Item>
										) }
									</Autocomplete.Collection>
								</Autocomplete.ListBody>
							</Autocomplete.List>
						</Autocomplete.Popup>
					</Autocomplete.Root>
				</WithSlotEnabled>
			);

			await user.type( screen.getByRole( 'combobox' ), 'Item 1' );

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

	describe( 'when disabled', () => {
		it( 'does not show the clear tooltip when disabled', async () => {
			await renderDisabledAutocompleteWithClear( true );
			await userEvent.hover(
				screen.getByLabelText( 'Clear', { selector: 'button' } )
			);

			expect( screen.queryByText( 'Clear' ) ).not.toBeInTheDocument();
		} );

		it( 'shows the clear tooltip when enabled', async () => {
			await renderDisabledAutocompleteWithClear( false );
			await userEvent.hover(
				screen.getByLabelText( 'Clear', { selector: 'button' } )
			);

			await expect.element( screen.getByText( 'Clear' ) ).toBeVisible();
		} );
	} );

	it( 'places inline list parts in the grid of the consumer', async () => {
		await render(
			<Autocomplete.Root items={ ITEMS } inline open>
				<Autocomplete.Input placeholder="Search" />
				<div
					data-testid="wrapper"
					style={ {
						display: 'grid',
						gridTemplateRows: 'auto minmax(0, 1fr)',
						height: 200,
					} }
				>
					<Autocomplete.Empty>No results.</Autocomplete.Empty>
					<Autocomplete.List>
						<Autocomplete.Collection>
							{ ( item: ( typeof ITEMS )[ number ] ) => (
								<Autocomplete.Item
									key={ item.id }
									value={ item }
								>
									<Autocomplete.ItemLabel>
										{ item.value }
									</Autocomplete.ItemLabel>
								</Autocomplete.Item>
							) }
						</Autocomplete.Collection>
					</Autocomplete.List>
				</div>
			</Autocomplete.Root>
		);

		const wrapperRect = screen
			.getByTestId( 'wrapper' )
			.getBoundingClientRect();
		const listRect = screen.getByRole( 'listbox' ).getBoundingClientRect();

		// The empty state is collapsed, so the list fills the second row.
		expect( listRect.top ).toBeCloseTo( wrapperRect.top );
		expect( listRect.bottom ).toBeCloseTo( wrapperRect.bottom );

		await userEvent.type( screen.getByRole( 'combobox' ), 'zzz' );
		const emptyRect = (
			await screen.findByText( 'No results.' )
		).getBoundingClientRect();

		expect( emptyRect.top ).toBeCloseTo( wrapperRect.top );
	} );

	it( 'aligns group labels and separators with the item text in an inline list', async () => {
		await render(
			<Autocomplete.Root items={ [ 'Apple' ] } inline open>
				<Autocomplete.Input aria-label="Fruit" />
				<Autocomplete.List>
					<Autocomplete.Group>
						<Autocomplete.GroupLabel>Fruit</Autocomplete.GroupLabel>
						<Autocomplete.Item value="Apple">
							<Autocomplete.ItemLabel>
								Apple
							</Autocomplete.ItemLabel>
						</Autocomplete.Item>
					</Autocomplete.Group>
					<Autocomplete.Separator data-testid="separator" />
				</Autocomplete.List>
			</Autocomplete.Root>
		);

		const itemRect = screen.getByRole( 'option' ).getBoundingClientRect();
		const itemTextRect = getTextRect( screen.getByText( 'Apple' ) );
		const labelTextRect = getTextRect( screen.getByText( 'Fruit' ) );
		const separatorRect = screen
			.getByTestId( 'separator' )
			.getBoundingClientRect();

		expect( itemTextRect.left ).toBeGreaterThan( itemRect.left );
		expect( labelTextRect.left ).toBeCloseTo( itemTextRect.left );
		expect( separatorRect.left ).toBeCloseTo( itemTextRect.left );
	} );

	it( 'aligns group labels with the first column in an inline grid', async () => {
		await render(
			<Autocomplete.Root items={ [ 'Apple' ] } inline open grid>
				<Autocomplete.Input aria-label="Fruit" />
				<Autocomplete.List>
					<Autocomplete.Group>
						<Autocomplete.GroupLabel>Fruit</Autocomplete.GroupLabel>
						<Autocomplete.Row>
							<Autocomplete.Item value="Apple">
								<Autocomplete.ItemLabel>
									Apple
								</Autocomplete.ItemLabel>
							</Autocomplete.Item>
						</Autocomplete.Row>
					</Autocomplete.Group>
				</Autocomplete.List>
			</Autocomplete.Root>
		);

		const cellRect = screen.getByRole( 'gridcell' ).getBoundingClientRect();
		const labelTextRect = getTextRect( screen.getByText( 'Fruit' ) );

		expect( labelTextRect.left ).toBeCloseTo( cellRect.left );
	} );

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
				<Autocomplete.Root items={ GROUPED_ITEMS }>
					<Autocomplete.Input placeholder="Search" />
					<Autocomplete.Popup>
						<Autocomplete.List>
							<Autocomplete.ListBody>
								<Autocomplete.Collection>
									{ ( group ) => (
										<Autocomplete.Group
											key={ group.label }
											ref={
												group.label === 'Group 1'
													? groupRef
													: undefined
											}
											items={ group.items }
										>
											<Autocomplete.GroupLabel
												ref={
													group.label === 'Group 1'
														? groupLabelRef
														: undefined
												}
											>
												{ group.label }
											</Autocomplete.GroupLabel>
											<Autocomplete.Collection>
												{ ( item ) => (
													<Autocomplete.Item
														key={ item.id }
														value={ item }
													>
														<Autocomplete.ItemLabel>
															{ item.value }
														</Autocomplete.ItemLabel>
													</Autocomplete.Item>
												) }
											</Autocomplete.Collection>
										</Autocomplete.Group>
									) }
								</Autocomplete.Collection>
							</Autocomplete.ListBody>
						</Autocomplete.List>
					</Autocomplete.Popup>
				</Autocomplete.Root>
			);

			await user.type( screen.getByRole( 'combobox' ), 'Item' );

			await waitFor( () => {
				expect( groupRef.current ).toBeInstanceOf( HTMLDivElement );
			} );
			expect( groupLabelRef.current ).toBeInstanceOf( HTMLDivElement );
		} );
	} );
} );
