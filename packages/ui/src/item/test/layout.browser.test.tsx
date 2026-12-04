import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { cdp, userEvent } from 'vitest/browser';
import '@wordpress/theme/design-tokens.css';
import { ThemeProvider } from '@wordpress/theme';
import { Badge } from '../../badge';
import { Button } from '../../button';
import * as Card from '../../card';
import * as Menu from '../../menu';
import * as Item from '../index';

// A row with a chevron and actions warns, which is tested in the jsdom tests.
vi.mock( import( '@wordpress/warning' ), () => ( { default: vi.fn() } ) );

/** The box inside the border and padding of an element. */
function contentBoxOf( element: Element ) {
	const { left, right } = element.getBoundingClientRect();
	const style = getComputedStyle( element );
	const start =
		parseFloat( style.borderInlineStartWidth ) +
		parseFloat( style.paddingInlineStart );
	const end =
		parseFloat( style.borderInlineEndWidth ) +
		parseFloat( style.paddingInlineEnd );
	return { right: right - end, width: right - left - start - end };
}

/**
 * Emulates a media feature in Chromium. The `CDPSession` type of Vitest
 * gains its methods from the Playwright provider, which only the test
 * runner depends on.
 */
async function emulateMediaFeature( name: string, value: string ) {
	const session = cdp() as unknown as {
		send: ( method: string, params: object ) => Promise< unknown >;
	};
	await session.send( 'Emulation.setEmulatedMedia', {
		features: [ { name, value } ],
	} );
}

/** The WCAG contrast ratio between two computed `rgb()` colors. */
function contrastRatio( foreground: string, background: string ) {
	const luminance = ( color: string ) => {
		const [ r, g, b ] = ( color.match( /[\d.]+/g ) ?? [] )
			.slice( 0, 3 )
			.map( ( channel ) => {
				const value = Number( channel ) / 255;
				return value <= 0.04045
					? value / 12.92
					: ( ( value + 0.055 ) / 1.055 ) ** 2.4;
			} );
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	};
	const [ lighter, darker ] = [
		luminance( foreground ),
		luminance( background ),
	].sort( ( a, b ) => b - a );
	return ( lighter + 0.05 ) / ( darker + 0.05 );
}

function elementAtCenterOf( element: Element ) {
	const { left, top, width, height } = element.getBoundingClientRect();
	return document.elementFromPoint( left + width / 2, top + height / 2 );
}

describe( 'Item layout', () => {
	it( 'makes the whole row the target of its button, and keeps the actions on top', async () => {
		await render(
			<Item.Group aria-label="Background">
				<Item.ButtonRow onClick={ () => {} }>
					<Item.Label>Color</Item.Label>
					<Item.Description>
						The color behind the content.
					</Item.Description>
					<Item.Actions>
						<Button size="compact">Reset background color</Button>
					</Item.Actions>
				</Item.ButtonRow>
			</Item.Group>
		);

		const row = screen.getByRole( 'button', { name: 'Color' } );
		const action = screen.getByRole( 'button', {
			name: 'Reset background color',
		} );

		// The button of the row covers the static parts of the row.
		expect(
			elementAtCenterOf(
				screen.getByText( 'The color behind the content.' )
			)
		).toBe( row );
		// The action is above the button of the row, not under it.
		expect( action ).toContainElement(
			elementAtCenterOf( action ) as HTMLElement
		);

		const rowRect = row.getBoundingClientRect();
		const listRect = screen.getByRole( 'listitem' ).getBoundingClientRect();
		expect( rowRect.width ).toBe( listRect.width );
		expect( rowRect.height ).toBe( listRect.height );
	} );

	it( 'leaves the space between two actions to the control of the row', async () => {
		await render(
			<Item.ButtonRow onClick={ () => {} }>
				<Item.Label>Soft shadow</Item.Label>
				<Item.Actions>
					<Button size="compact">Edit soft shadow</Button>
					<Button size="compact">Remove soft shadow</Button>
				</Item.Actions>
			</Item.ButtonRow>
		);

		const edit = screen
			.getByRole( 'button', { name: 'Edit soft shadow' } )
			.getBoundingClientRect();
		const remove = screen
			.getByRole( 'button', { name: 'Remove soft shadow' } )
			.getBoundingClientRect();

		expect(
			document.elementFromPoint(
				( edit.right + remove.left ) / 2,
				edit.top + edit.height / 2
			)
		).toBe( screen.getByRole( 'button', { name: 'Soft shadow' } ) );
	} );

	it( 'keeps static parts that create their own stacking context under the control of the row', async () => {
		await render(
			<div dir="rtl">
				<Item.ButtonRow onClick={ () => {} }>
					<Item.Media>
						<span
							data-testid="media"
							style={ {
								display: 'inline-block',
								width: 32,
								height: 32,
								position: 'relative',
								transform: 'translateZ(0)',
								zIndex: 2,
							} }
						/>
					</Item.Media>
					<Item.Label>Color</Item.Label>
					<Item.Chevron data-testid="chevron" />
				</Item.ButtonRow>
			</div>
		);

		const row = screen.getByRole( 'button', { name: 'Color' } );

		// The chevron is mirrored with a transform in right-to-left, and
		// the media holds a positioned element.
		expect( elementAtCenterOf( screen.getByTestId( 'chevron' ) ) ).toBe(
			row
		);
		expect( elementAtCenterOf( screen.getByTestId( 'media' ) ) ).toBe(
			row
		);
	} );

	it( 'wraps a long label without a space, so it does not run under the actions', async () => {
		await render(
			<div style={ { width: 240 } }>
				<Item.ContentRow>
					<Item.Label>
						featuredimagefortheannualreport2026final.png
					</Item.Label>
					<Item.Actions>
						<Button size="compact">Remove image</Button>
					</Item.Actions>
				</Item.ContentRow>
			</div>
		);

		// The text, not the box of the label: overflowing text paints
		// outside the box.
		const range = document.createRange();
		range.selectNodeContents(
			screen.getByText( 'featuredimagefortheannualreport2026final.png' )
		);
		const label = range.getBoundingClientRect();
		const action = screen
			.getByRole( 'button', { name: 'Remove image' } )
			.getBoundingClientRect();

		expect( label.right ).toBeLessThanOrEqual( action.left );
	} );

	it( 'wraps a long meta value, so the actions stay in the row', async () => {
		await render(
			<div style={ { width: 320 } }>
				<Item.ContentRow data-testid="row">
					<Item.Label>Webhook</Item.Label>
					<Item.Meta data-testid="meta">
						https://example.com/hooks/abcdefghijklmnopqrstuvwxyz0123456789
					</Item.Meta>
					<Item.Actions>
						{ /* A fixed width, so that the result does not depend on the fonts. */ }
						<Button size="compact" style={ { width: 160 } }>
							Remove webhook
						</Button>
					</Item.Actions>
				</Item.ContentRow>
			</div>
		);

		const row = contentBoxOf( screen.getByTestId( 'row' ) );
		const metaElement = screen.getByTestId( 'meta' );
		const action = screen
			.getByRole( 'button', { name: 'Remove webhook' } )
			.getBoundingClientRect();

		// The meta wraps, and leaves the label most of the row.
		expect( metaElement.getBoundingClientRect().width ).toBeLessThan(
			row.width / 2
		);
		expect( action.right ).toBeLessThanOrEqual( row.right + 0.5 );
	} );

	it( 'keeps a short meta value on one line in a sidebar-width row', async () => {
		await render(
			<>
				<div style={ { width: 280 } }>
					<Item.Group aria-label="Block settings" density="compact">
						<Item.LinkRow href="/comments">
							<Item.Label>Comments</Item.Label>
							<Item.Meta>
								<Badge data-testid="badge">Enabled</Badge>
							</Item.Meta>
							<Item.Chevron />
						</Item.LinkRow>
					</Item.Group>
				</div>
				<Badge data-testid="reference">Enabled</Badge>
			</>
		);

		expect(
			screen.getByTestId( 'badge' ).getBoundingClientRect().height
		).toBe(
			screen.getByTestId( 'reference' ).getBoundingClientRect().height
		);
	} );

	it( 'keeps wide actions in a narrow row that has media', async () => {
		await render(
			<div style={ { width: 240 } }>
				<Item.ContentRow data-testid="row">
					<Item.Media>
						<span
							style={ {
								display: 'block',
								width: 24,
								height: 24,
							} }
						/>
					</Item.Media>
					<Item.Label>Webhook</Item.Label>
					<Item.Actions>
						<Button size="compact" style={ { width: 130 } }>
							Remove webhook
						</Button>
					</Item.Actions>
				</Item.ContentRow>
			</div>
		);

		const row = contentBoxOf( screen.getByTestId( 'row' ) );
		const action = screen
			.getByRole( 'button', { name: 'Remove webhook' } )
			.getBoundingClientRect();

		expect( action.right ).toBeLessThanOrEqual( row.right + 0.5 );
	} );

	it( 'styles a row by its own control, not by a row nested in its actions', async () => {
		await render(
			<>
				<Item.ButtonRow onClick={ () => {} }>
					<Item.Label>Plain</Item.Label>
				</Item.ButtonRow>
				<Item.ButtonRow onClick={ () => {} }>
					<Item.Label>Outer</Item.Label>
					<Item.Actions>
						{ /* A popup mounted in the subtree of the row. */ }
						<div>
							<Item.ButtonRow onClick={ () => {} } disabled>
								<Item.Label>Inner</Item.Label>
								<Item.Description>
									Unavailable.
								</Item.Description>
							</Item.ButtonRow>
						</div>
					</Item.Actions>
				</Item.ButtonRow>
			</>
		);

		const plain = getComputedStyle( screen.getByText( 'Plain' ) );
		const outer = getComputedStyle( screen.getByText( 'Outer' ) );

		expect( outer.color ).toBe( plain.color );
		expect( outer.gridRowEnd ).toBe( plain.gridRowEnd );
	} );

	it( 'keeps the browser cursor on a link row, and the control cursor on a button row', async () => {
		await render(
			<ThemeProvider cursor={ { control: 'default' } }>
				<a href="#reference">Reference</a>
				<Item.LinkRow href="#zones">
					<Item.Label>Zones</Item.Label>
				</Item.LinkRow>
				<Item.ButtonRow onClick={ () => {} }>
					<Item.Label>Recalculate</Item.Label>
				</Item.ButtonRow>
			</ThemeProvider>
		);

		expect(
			getComputedStyle( screen.getByRole( 'link', { name: 'Zones' } ) )
				.cursor
		).toBe(
			getComputedStyle(
				screen.getByRole( 'link', { name: 'Reference' } )
			).cursor
		);
		expect(
			getComputedStyle(
				screen.getByRole( 'button', { name: 'Recalculate' } )
			).cursor
		).toBe( 'default' );
	} );

	it( 'rounds the control of the first and of the last row to follow the frame', async () => {
		await render(
			<Item.Group aria-label="Shipping">
				<Item.LinkRow href="#zones">
					<Item.Label>Zones</Item.Label>
				</Item.LinkRow>
				<Item.ButtonRow onClick={ () => {} }>
					<Item.Label>Recalculate</Item.Label>
				</Item.ButtonRow>
			</Item.Group>
		);

		// The focus ring follows these radii. A square ring would be
		// clipped by the rounded corners of the frame.
		const first = getComputedStyle(
			screen.getByRole( 'link', { name: 'Zones' } )
		);
		expect( first.borderStartStartRadius ).not.toBe( '0px' );
		expect( first.borderStartEndRadius ).not.toBe( '0px' );
		expect( first.borderEndStartRadius ).toBe( '0px' );
		expect( first.borderEndEndRadius ).toBe( '0px' );

		const last = getComputedStyle(
			screen.getByRole( 'button', { name: 'Recalculate' } )
		);
		expect( last.borderStartStartRadius ).toBe( '0px' );
		expect( last.borderStartEndRadius ).toBe( '0px' );
		expect( last.borderEndStartRadius ).not.toBe( '0px' );
		expect( last.borderEndEndRadius ).not.toBe( '0px' );
	} );

	it( 'leaves the frame to the card inside `Card.FullBleed`, and keeps a line above the first row', async () => {
		await render(
			<Card.Root>
				<Card.Header>
					<Card.Title>Payment gateways</Card.Title>
				</Card.Header>
				<Card.Content>
					<Card.FullBleed>
						<Item.Group aria-label="In a card">
							<Item.LinkRow href="#card">
								<Item.Label>Card payments</Item.Label>
							</Item.LinkRow>
						</Item.Group>
					</Card.FullBleed>
				</Card.Content>
			</Card.Root>
		);

		const inCard = getComputedStyle(
			screen.getByRole( 'list', { name: 'In a card' } )
		);
		// The line that separates the rows from the card header.
		expect( inCard.borderBlockStartWidth ).not.toBe( '0px' );
		expect( inCard.borderInlineStartWidth ).toBe( '0px' );
		expect( inCard.borderBlockEndWidth ).toBe( '0px' );
		expect( inCard.borderStartStartRadius ).toBe( '0px' );
		const link = getComputedStyle(
			screen.getByRole( 'link', { name: 'Card payments' } )
		);
		// The top of the row is under the card header, in the middle of
		// the card.
		expect( link.borderStartStartRadius ).toBe( '0px' );
		// The bottom of the row is flush with the bottom of the card. It
		// follows the corners of the card, so that the card does not clip
		// the focus ring at an angle.
		expect( link.borderEndStartRadius ).not.toBe( '0px' );
		expect( link.borderEndEndRadius ).not.toBe( '0px' );
	} );

	it( 'leaves out the line above a group that is flush with the top of a card', async () => {
		await render(
			<Card.Root>
				<Card.Content>
					<Card.FullBleed>
						<Item.Group aria-label="At the top">
							<Item.LinkRow href="#card">
								<Item.Label>Card payments</Item.Label>
							</Item.LinkRow>
						</Item.Group>
					</Card.FullBleed>
				</Card.Content>
			</Card.Root>
		);

		// The border of the card already separates the rows from the edge.
		expect(
			getComputedStyle(
				screen.getByRole( 'list', { name: 'At the top' } )
			).borderBlockStartWidth
		).toBe( '0px' );
	} );

	it( 'keeps the label and the description together next to a tall part', async () => {
		await render(
			<Item.ContentRow>
				<Item.Media data-testid="media">
					<span
						style={ { display: 'block', width: 64, height: 64 } }
					/>
				</Item.Media>
				<Item.Label>Profile photo</Item.Label>
				<Item.Description>Shown next to your posts.</Item.Description>
			</Item.ContentRow>
		);

		const label = screen.getByText( 'Profile photo' );
		const description = screen.getByText( 'Shown next to your posts.' );
		const media = screen.getByTestId( 'media' );

		// The description starts right under the label: the only space
		// between them is the padding of the description.
		expect( description.getBoundingClientRect().top ).toBeCloseTo(
			label.getBoundingClientRect().bottom,
			0
		);

		// The two texts center together against the media.
		const mediaRect = media.getBoundingClientRect();
		const textCenter =
			( label.getBoundingClientRect().top +
				description.getBoundingClientRect().bottom ) /
			2;
		expect( textCenter ).toBeCloseTo(
			mediaRect.top + mediaRect.height / 2,
			0
		);
	} );

	it( 'dims every part of a disabled button row', async () => {
		await render(
			<Item.ButtonRow onClick={ () => {} } disabled>
				<Item.Media data-testid="media">
					<svg width="24" height="24" />
				</Item.Media>
				<Item.Label>Export</Item.Label>
				<Item.Description>Download a copy.</Item.Description>
				<Item.Meta>Weekly</Item.Meta>
				<Item.Chevron data-testid="chevron" />
			</Item.ButtonRow>
		);

		const disabledColor = getComputedStyle(
			screen.getByText( 'Export' )
		).color;
		for ( const part of [
			screen.getByText( 'Download a copy.' ),
			screen.getByText( 'Weekly' ),
			screen.getByTestId( 'media' ),
			screen.getByTestId( 'chevron' ),
		] ) {
			expect( getComputedStyle( part ).color ).toBe( disabledColor );
		}
	} );

	it( 'keeps the description readable on a hovered row', async () => {
		// No transition, so that the tint is final when it is measured.
		await emulateMediaFeature( 'prefers-reduced-motion', 'reduce' );

		try {
			await render(
				<Item.LinkRow href="/users" data-testid="control">
					<Item.Label>Users</Item.Label>
					<Item.Description>Manage who can sign in.</Item.Description>
				</Item.LinkRow>
			);

			const control = screen.getByTestId( 'control' );
			await userEvent.hover( control );

			// Only `className` and `style` reach the row, so it has no
			// test id: the tint is on the parent of the link.
			// eslint-disable-next-line testing-library/no-node-access
			const row = getComputedStyle( control.parentElement! );
			const description = getComputedStyle(
				screen.getByText( 'Manage who can sign in.' )
			);
			expect(
				contrastRatio( description.color, row.backgroundColor )
			).toBeGreaterThanOrEqual( 4.5 );
		} finally {
			await emulateMediaFeature( 'prefers-reduced-motion', '' );
		}
	} );

	it( 'dims a button row disabled by its fieldset', async () => {
		await render(
			<>
				<fieldset disabled>
					<Item.ButtonRow onClick={ () => {} }>
						<Item.Label>Export</Item.Label>
					</Item.ButtonRow>
				</fieldset>
				<Item.ButtonRow onClick={ () => {} } disabled>
					<Item.Label>Import</Item.Label>
				</Item.ButtonRow>
			</>
		);

		expect( getComputedStyle( screen.getByText( 'Export' ) ).color ).toBe(
			getComputedStyle( screen.getByText( 'Import' ) ).color
		);
	} );

	it( 'shows the chevron in the text color in forced colors', async () => {
		await emulateMediaFeature( 'forced-colors', 'active' );

		try {
			await render(
				<>
					<Item.LinkRow href="/styles">
						<Item.Label>Styles</Item.Label>
						<Item.Chevron data-testid="chevron" />
					</Item.LinkRow>
					<span>Reference</span>
				</>
			);

			expect(
				getComputedStyle( screen.getByTestId( 'chevron' ) ).color
			).toBe( getComputedStyle( screen.getByText( 'Reference' ) ).color );
		} finally {
			await emulateMediaFeature( 'forced-colors', '' );
		}
	} );

	it( 'shows the label of a link row in the link color in forced colors', async () => {
		await emulateMediaFeature( 'forced-colors', 'active' );

		try {
			await render(
				<>
					<Item.LinkRow href="/styles">
						<Item.Label>Styles</Item.Label>
					</Item.LinkRow>
					<a href="/reference">Reference</a>
				</>
			);

			expect(
				getComputedStyle( screen.getByText( 'Styles' ) ).color
			).toBe(
				getComputedStyle(
					screen.getByRole( 'link', { name: 'Reference' } )
				).color
			);
		} finally {
			await emulateMediaFeature( 'forced-colors', '' );
		}
	} );

	it( 'takes the corners of a card, and leaves out its lines, only at the edges of its `Card.FullBleed`', async () => {
		await render(
			<Card.Root>
				<Card.Content>
					<Card.FullBleed>
						<p>Shipping options for your store.</p>
						<Item.Group aria-label="Zones">
							<Item.LinkRow href="#zones">
								<Item.Label>Zones</Item.Label>
							</Item.LinkRow>
						</Item.Group>
						<p>Rates update every night.</p>
					</Card.FullBleed>
				</Card.Content>
			</Card.Root>
		);

		// Content sits between the rows and both edges of the card.
		const list = getComputedStyle(
			screen.getByRole( 'list', { name: 'Zones' } )
		);
		expect( list.borderBlockStartWidth ).not.toBe( '0px' );
		expect( list.borderBlockEndWidth ).not.toBe( '0px' );
		const link = getComputedStyle(
			screen.getByRole( 'link', { name: 'Zones' } )
		);
		expect( link.borderStartStartRadius ).toBe( '0px' );
		expect( link.borderEndStartRadius ).toBe( '0px' );
	} );

	it( 'draws a line below a group in a card when more content follows it', async () => {
		await render(
			<Card.Root>
				<Card.Content>
					<Card.FullBleed>
						<Item.Group aria-label="Site">
							<Item.LinkRow href="#general">
								<Item.Label>General</Item.Label>
							</Item.LinkRow>
						</Item.Group>
					</Card.FullBleed>
					<a href="#all">All settings</a>
				</Card.Content>
			</Card.Root>
		);

		expect(
			getComputedStyle( screen.getByRole( 'list', { name: 'Site' } ) )
				.borderBlockEndWidth
		).not.toBe( '0px' );
	} );

	it( 'does not draw an empty group', async () => {
		await render(
			<Item.Group aria-label="Results" data-testid="group">
				{ false }
			</Item.Group>
		);

		expect(
			screen.getByTestId( 'group' ).getBoundingClientRect().height
		).toBe( 0 );
	} );

	it( 'drops the tint of a row while one of its actions is hovered', async () => {
		// No transition, so that the tint is final when it is measured.
		await emulateMediaFeature( 'prefers-reduced-motion', 'reduce' );
		onTestFinished( () =>
			emulateMediaFeature( 'prefers-reduced-motion', '' )
		);

		await render(
			<>
				<Item.ButtonRow onClick={ () => {} }>
					<Item.Label>Background</Item.Label>
					<Item.Actions>
						<Button size="compact">Reset background color</Button>
					</Item.Actions>
				</Item.ButtonRow>
				<Item.ButtonRow onClick={ () => {} }>
					<Item.Label>Text</Item.Label>
				</Item.ButtonRow>
			</>
		);

		// Only `className` and `style` reach a row, so it has no test id.
		const backgroundOfRow = ( name: string ) =>
			getComputedStyle(
				// eslint-disable-next-line testing-library/no-node-access
				screen.getByRole( 'button', { name } ).parentElement!
			).backgroundColor;

		await userEvent.hover(
			screen.getByRole( 'button', { name: 'Background' } )
		);
		expect( backgroundOfRow( 'Background' ) ).not.toBe(
			backgroundOfRow( 'Text' )
		);

		await userEvent.hover(
			screen.getByRole( 'button', { name: 'Reset background color' } )
		);
		expect( backgroundOfRow( 'Background' ) ).toBe(
			backgroundOfRow( 'Text' )
		);
	} );

	it( 'tints a button row while the popup it opens is open', async () => {
		// No transition, so that the tint of the hover is gone at once.
		await emulateMediaFeature( 'prefers-reduced-motion', 'reduce' );
		onTestFinished( () =>
			emulateMediaFeature( 'prefers-reduced-motion', '' )
		);

		await render(
			<>
				<Menu.Root>
					<Menu.Trigger
						render={
							<Item.ButtonRow>
								<Item.Label>Sort by</Item.Label>
							</Item.ButtonRow>
						}
					/>
					<Menu.Popup>
						<Menu.Item>
							<Menu.ItemLabel>Name</Menu.ItemLabel>
						</Menu.Item>
					</Menu.Popup>
				</Menu.Root>
				<Item.ButtonRow onClick={ () => {} }>
					<Item.Label>Filter</Item.Label>
				</Item.ButtonRow>
			</>
		);

		const control = screen.getByRole( 'button', { name: 'Sort by' } );
		await userEvent.click( control );
		await screen.findByRole( 'menu' );
		// Away from the row, so that the tint is not the hover tint.
		await userEvent.unhover( control );

		// Only `className` and `style` reach a row, so it has no test id.
		const backgroundOfRow = ( name: string ) =>
			getComputedStyle(
				// eslint-disable-next-line testing-library/no-node-access
				screen.getByRole( 'button', { name } ).parentElement!
			).backgroundColor;
		expect( backgroundOfRow( 'Sort by' ) ).not.toBe(
			backgroundOfRow( 'Filter' )
		);
	} );

	it( 'shows the chevron only in a row without actions', async () => {
		await render(
			<Item.LinkRow href="#styles">
				<Item.Label>Styles</Item.Label>
				<Item.Chevron data-testid="chevron" />
				<Item.Actions>
					<Button size="compact">Reset styles</Button>
				</Item.Actions>
			</Item.LinkRow>
		);

		expect(
			screen.getByTestId( 'chevron' ).getBoundingClientRect().width
		).toBe( 0 );
	} );

	it( 'outlines a hovered row in forced colors, where the tint does not show', async () => {
		await emulateMediaFeature( 'forced-colors', 'active' );

		try {
			await render(
				<Item.LinkRow href="/users" data-testid="control">
					<Item.Label>Users</Item.Label>
				</Item.LinkRow>
			);

			const control = screen.getByTestId( 'control' );
			await userEvent.hover( control );

			// eslint-disable-next-line testing-library/no-node-access
			const row = getComputedStyle( control.parentElement! );
			expect( parseFloat( row.outlineWidth ) ).toBeGreaterThan( 0 );
		} finally {
			await emulateMediaFeature( 'forced-colors', '' );
		}
	} );

	it( 'follows the direction set on a container', async () => {
		await render(
			<div dir="rtl">
				<Item.LinkRow href="#styles">
					<Item.Label>Styles</Item.Label>
					<Item.Chevron data-testid="chevron" />
				</Item.LinkRow>
			</div>
		);

		const chevron = screen.getByTestId( 'chevron' );
		// The chevron is at the start of the line, mirrored to point left.
		expect( chevron.getBoundingClientRect().right ).toBeLessThan(
			screen.getByText( 'Styles' ).getBoundingClientRect().left
		);
		expect( getComputedStyle( chevron ).transform ).not.toBe( 'none' );
	} );

	it( 'draws a frame around a row outside a group', async () => {
		await render(
			<Item.ContentRow data-testid="row">
				<Item.Label>Billing history</Item.Label>
			</Item.ContentRow>
		);

		expect(
			getComputedStyle( screen.getByTestId( 'row' ) ).borderTopWidth
		).not.toBe( '0px' );
	} );

	it( 'draws one frame around a joined group, and one around each row of a detached group', async () => {
		await render(
			<>
				<Item.Group aria-label="Joined">
					<Item.ContentRow>
						<Item.Label>First</Item.Label>
					</Item.ContentRow>
				</Item.Group>
				<Item.Group aria-label="Detached" variant="detached">
					<Item.ContentRow>
						<Item.Label>Second</Item.Label>
					</Item.ContentRow>
				</Item.Group>
			</>
		);

		const joined = screen.getByRole( 'list', { name: 'Joined' } );
		const detached = screen.getByRole( 'list', { name: 'Detached' } );
		const [ joinedItem, detachedItem ] = screen.getAllByRole( 'listitem' );

		expect( getComputedStyle( joined ).borderInlineStartWidth ).not.toBe(
			'0px'
		);
		expect( getComputedStyle( joinedItem ).borderInlineStartWidth ).toBe(
			'0px'
		);
		expect( getComputedStyle( detached ).borderInlineStartWidth ).toBe(
			'0px'
		);
		expect(
			getComputedStyle( detachedItem ).borderInlineStartWidth
		).not.toBe( '0px' );
	} );
} );
