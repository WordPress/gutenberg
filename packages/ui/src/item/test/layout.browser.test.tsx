import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { cdp, userEvent } from 'vitest/browser';
import '@wordpress/theme/design-tokens.css';
import { Badge } from '../../badge';
import { Button } from '../../button';
import * as Card from '../../card';
import * as Item from '../index';

/** The box inside the border and padding of an element. */
/**
 * The chevron at the end of a link row: the only `svg` directly in the row.
 *
 * @param control The link of the row.
 */
function chevronOf( control: HTMLElement ) {
	// The chevron has no role or text of its own to query by.
	return control.parentElement?.querySelector( ':scope > svg' ) ?? null;
}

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
				<Item.LinkRow href="#color">
					<Item.Visual>
						<span
							data-testid="visual"
							style={ {
								display: 'inline-block',
								width: 32,
								height: 32,
								position: 'relative',
								transform: 'translateZ(0)',
								zIndex: 2,
							} }
						/>
					</Item.Visual>
					<Item.Label>Color</Item.Label>
				</Item.LinkRow>
			</div>
		);

		const row = screen.getByRole( 'link', { name: 'Color' } );

		// The chevron is mirrored with a transform in right-to-left, and
		// the visual holds a positioned element.
		expect( elementAtCenterOf( chevronOf( row )! ) ).toBe( row );
		expect( elementAtCenterOf( screen.getByTestId( 'visual' ) ) ).toBe(
			row
		);
	} );

	it( 'wraps a long label without a space, so it does not run under the actions', async () => {
		await render(
			<div style={ { width: 400 } }>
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

	it( 'moves a long meta value under the label, and the actions under it', async () => {
		await render(
			<div style={ { width: 400 } }>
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
		const label = screen.getByText( 'Webhook' ).getBoundingClientRect();
		const meta = screen.getByTestId( 'meta' ).getBoundingClientRect();
		const action = screen
			.getByRole( 'button', { name: 'Remove webhook' } )
			.getBoundingClientRect();

		expect( meta.top ).toBeGreaterThanOrEqual( label.bottom );
		expect( meta.right ).toBeLessThanOrEqual( row.right + 0.5 );
		expect( action.top ).toBeGreaterThanOrEqual( meta.bottom );
		expect( action.left ).toBeCloseTo( label.left, 0 );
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

	it( 'keeps wide actions in a narrow row that has a visual', async () => {
		await render(
			<div style={ { width: 240 } }>
				<Item.ContentRow data-testid="row">
					<Item.Visual>
						<span
							style={ {
								display: 'block',
								width: 24,
								height: 24,
							} }
						/>
					</Item.Visual>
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
				<Item.Visual data-testid="visual">
					<span
						style={ { display: 'block', width: 64, height: 64 } }
					/>
				</Item.Visual>
				<Item.Label>Profile photo</Item.Label>
				<Item.Description>Shown next to your posts.</Item.Description>
			</Item.ContentRow>
		);

		const label = screen.getByText( 'Profile photo' );
		const description = screen.getByText( 'Shown next to your posts.' );
		const visual = screen.getByTestId( 'visual' );

		// The description starts right under the label: the only space
		// between them is the padding of the description.
		expect( description.getBoundingClientRect().top ).toBeCloseTo(
			label.getBoundingClientRect().bottom,
			0
		);

		// The two texts center together against the visual.
		const visualRect = visual.getBoundingClientRect();
		const textCenter =
			( label.getBoundingClientRect().top +
				description.getBoundingClientRect().bottom ) /
			2;
		expect( textCenter ).toBeCloseTo(
			visualRect.top + visualRect.height / 2,
			0
		);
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

	it( 'adapts the link label, the chevron and the hovered row to forced colors', async () => {
		await emulateMediaFeature( 'forced-colors', 'active' );

		try {
			await render(
				<>
					<Item.LinkRow href="/users" data-testid="control">
						<Item.Label>Users</Item.Label>
					</Item.LinkRow>
					<a href="/reference">Reference</a>
					<span>Text</span>
				</>
			);

			// The label is not inside the link, so it takes the link color
			// itself.
			expect(
				getComputedStyle( screen.getByText( 'Users' ) ).color
			).toBe(
				getComputedStyle(
					screen.getByRole( 'link', { name: 'Reference' } )
				).color
			);
			// The chevron sets its color on the svg, which forced colors
			// leave alone by default.
			expect(
				getComputedStyle(
					chevronOf( screen.getByTestId( 'control' ) )!
				).color
			).toBe( getComputedStyle( screen.getByText( 'Text' ) ).color );

			// Forced colors drop the hover tint, so an outline shows it.
			const control = screen.getByTestId( 'control' );
			await userEvent.hover( control );
			// Only `className` and `style` reach the row, so it has no test id.
			// eslint-disable-next-line testing-library/no-node-access
			const row = getComputedStyle( control.parentElement! );
			expect( parseFloat( row.outlineWidth ) ).toBeGreaterThan( 0 );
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

	it( 'follows the direction set on a container', async () => {
		await render(
			<div dir="rtl">
				<Item.LinkRow href="#styles">
					<Item.Label>Styles</Item.Label>
				</Item.LinkRow>
			</div>
		);

		const chevron = chevronOf( screen.getByRole( 'link' ) )!;
		// The chevron is at the start of the line, mirrored to point left.
		expect( chevron.getBoundingClientRect().right ).toBeLessThan(
			screen.getByText( 'Styles' ).getBoundingClientRect().left
		);
		expect( getComputedStyle( chevron ).transform ).not.toBe( 'none' );
	} );

	it( 'shows the chevron of a link row after its actions', async () => {
		await render(
			<Item.LinkRow href="#payments">
				<Item.Label>Payments</Item.Label>
				<Item.Actions>
					<Button size="compact">More actions for Payments</Button>
				</Item.Actions>
			</Item.LinkRow>
		);

		const chevron = chevronOf(
			screen.getByRole( 'link', { name: 'Payments' } )
		)!;
		const action = screen
			.getByRole( 'button', { name: 'More actions for Payments' } )
			.getBoundingClientRect();

		expect( getComputedStyle( chevron ).display ).not.toBe( 'none' );
		expect( chevron.getBoundingClientRect().left ).toBeGreaterThan(
			action.right
		);
	} );

	it.each( [
		[ 'default', 'compact' ],
		[ 'compact', 'small' ],
	] as const )(
		'gives a %s row with only a chevron the height of a row with a control',
		async ( density, size ) => {
			await render(
				<Item.Group aria-label="Settings" density={ density }>
					<Item.LinkRow href="#general">
						<Item.Label>General</Item.Label>
					</Item.LinkRow>
					<Item.ContentRow>
						<Item.Label>Comments</Item.Label>
						<Item.Actions>
							<Button size={ size }>Edit comments</Button>
						</Item.Actions>
					</Item.ContentRow>
				</Item.Group>
			);

			// Without the line between the rows.
			const [ link, content ] = screen.getAllByRole( 'listitem' );
			expect( link.clientHeight ).toBe( content.clientHeight );
		}
	);

	it( 'moves the meta and the actions under the label together, on one line, when they do not fit beside it', async () => {
		await render(
			<div style={ { width: 300 } }>
				<Item.ContentRow>
					<Item.Label>Payment methods</Item.Label>
					<Item.Meta data-testid="meta">3 active</Item.Meta>
					<Item.Actions>
						<Button
							size="compact"
							aria-label="Edit payment methods"
						>
							Edit
						</Button>
						<Button
							size="compact"
							aria-label="Remove payment methods"
						>
							Remove
						</Button>
					</Item.Actions>
				</Item.ContentRow>
			</div>
		);

		const label = screen
			.getByText( 'Payment methods' )
			.getBoundingClientRect();
		const meta = screen.getByTestId( 'meta' ).getBoundingClientRect();
		const action = screen
			.getByRole( 'button', { name: 'Edit payment methods' } )
			.getBoundingClientRect();

		// The label keeps the width of the row, so it stays on one line.
		expect( label.height ).toBeLessThan( 30 );
		expect( meta.top ).toBeGreaterThanOrEqual( label.bottom );
		expect( meta.left ).toBeCloseTo( label.left, 0 );
		// The first action shares the line of the meta.
		expect( action.left ).toBeGreaterThan( meta.right );
		expect( action.top ).toBeLessThan( meta.bottom );
	} );

	it( 'keeps a small action beside the label of a narrow row', async () => {
		await render(
			<div style={ { width: 280 } }>
				<Item.ContentRow>
					<Item.Label>Comment alerts</Item.Label>
					<Item.Description>Email and push.</Item.Description>
					<Item.Actions>
						<Button size="compact" style={ { width: 32 } }>
							On
						</Button>
					</Item.Actions>
				</Item.ContentRow>
			</div>
		);

		const label = screen
			.getByText( 'Comment alerts' )
			.getBoundingClientRect();
		const action = screen
			.getByRole( 'button', { name: 'On' } )
			.getBoundingClientRect();

		expect( action.left ).toBeGreaterThan( label.right );
		expect( action.top ).toBeLessThan( label.bottom );
	} );

	it( 'wraps a long label beside the actions, rather than moving them under it', async () => {
		await render(
			<div style={ { width: 430 } }>
				<Item.ContentRow>
					<Item.Label>
						Allow people to submit comments on new posts
					</Item.Label>
					<Item.Actions>
						{ /* A fixed width, so that the result does not depend on the fonts. */ }
						<Button size="compact" style={ { width: 130 } }>
							Edit comments
						</Button>
					</Item.Actions>
				</Item.ContentRow>
			</div>
		);

		const label = screen
			.getByText( 'Allow people to submit comments on new posts' )
			.getBoundingClientRect();
		const action = screen
			.getByRole( 'button', { name: 'Edit comments' } )
			.getBoundingClientRect();

		expect( action.left ).toBeGreaterThan( label.right );
		expect( action.top ).toBeLessThan( label.bottom );
	} );

	it( 'keeps the actions beside the label, whatever the length of the description', async () => {
		await render(
			<div style={ { width: 430 } }>
				<Item.ContentRow>
					<Item.Label>Search engines</Item.Label>
					<Item.Description>
						Ask search engines not to index this site. It is up to
						them to honor the request, and some may not.
					</Item.Description>
					<Item.Actions>
						<Button size="compact">Change</Button>
					</Item.Actions>
				</Item.ContentRow>
			</div>
		);

		const description = screen
			.getByText( /Ask search engines/ )
			.getBoundingClientRect();
		const action = screen
			.getByRole( 'button', { name: 'Change' } )
			.getBoundingClientRect();

		expect( action.left ).toBeGreaterThan( description.right );
	} );

	it( 'takes its width from its content in a container sized by its content', async () => {
		await render(
			<div style={ { display: 'inline-block' } }>
				<Item.ContentRow>
					<Item.Label>Payment methods</Item.Label>
					<Item.Actions>
						<Button size="compact">Edit</Button>
					</Item.Actions>
				</Item.ContentRow>
			</div>
		);

		const label = screen
			.getByText( 'Payment methods' )
			.getBoundingClientRect();
		const action = screen
			.getByRole( 'button', { name: 'Edit' } )
			.getBoundingClientRect();

		// One line: the label is not squeezed, and the action is beside it.
		expect( label.height ).toBeLessThan( 30 );
		expect( action.left ).toBeGreaterThan( label.right );
	} );

	it( 'measures the width cap of the label in the font of the label, not in the font of the page', async () => {
		await render(
			<div style={ { fontFamily: 'serif', fontWeight: 'normal' } }>
				<Item.ContentRow>
					<Item.Label>Payment methods</Item.Label>
				</Item.ContentRow>
			</div>
		);

		const label = screen.getByText( 'Payment methods' );
		// The block of the label and the description, which holds the cap.
		// It has no role or text of its own to query by.
		// eslint-disable-next-line testing-library/no-node-access
		const text = label.parentElement!;

		expect( getComputedStyle( text ).fontFamily ).toBe(
			getComputedStyle( label ).fontFamily
		);
		expect( getComputedStyle( text ).fontWeight ).toBe(
			getComputedStyle( label ).fontWeight
		);
	} );

	it( 'lays out the label and the description as blocks, so they wrap as `Text` does', async () => {
		await render(
			<Item.ContentRow>
				<Item.Label>Payment methods</Item.Label>
				<Item.Description>Cards and wallets.</Item.Description>
			</Item.ContentRow>
		);

		for ( const text of [ 'Payment methods', 'Cards and wallets.' ] ) {
			const style = getComputedStyle( screen.getByText( text ) );
			expect( style.display ).toBe( 'block' );
			expect( style.textWrapStyle ).toBe( 'pretty' );
		}
	} );

	it( 'keeps the meta and the actions beside the label in a compact row at the width of the block inspector', async () => {
		await render(
			<div style={ { width: 248 } }>
				<Item.Group aria-label="Background" density="compact">
					<Item.ButtonRow onClick={ () => {} }>
						<Item.Label>Color</Item.Label>
						<Item.Meta data-testid="meta">#1e1e1e</Item.Meta>
						<Item.Actions>
							<Button size="small">Reset</Button>
						</Item.Actions>
					</Item.ButtonRow>
				</Item.Group>
			</div>
		);

		const label = screen.getByText( 'Color' ).getBoundingClientRect();
		const meta = screen.getByTestId( 'meta' ).getBoundingClientRect();

		expect( meta.left ).toBeGreaterThanOrEqual( label.right );
		expect( meta.top ).toBeLessThan( label.bottom );
	} );
} );
