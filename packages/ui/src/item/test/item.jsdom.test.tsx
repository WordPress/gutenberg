import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createPortal, createRef } from '@wordpress/element';
import warning from '@wordpress/warning';
import { Badge } from '../../badge';
import { Button } from '../../button';
import * as Item from '../index';

vi.mock( import( '@wordpress/warning' ), () => ( { default: vi.fn() } ) );

const LABEL_WARNING =
	'Item: an <Item.LinkRow> or <Item.ButtonRow> needs an <Item.Label>. Without it the link or button of the row has no accessible name.';
const misplacedWarning = ( part: string ) =>
	`Item: render <Item.${ part }> as a direct child of its row, or inside a fragment. Inside another component, the row cannot find it, so it is not laid out with the other parts.`;
const DESTINATION_WARNING =
	'Item.LinkRow: pass an `href`, or a `render` prop that supplies one. Without it the row is not a link, and keyboard users cannot reach it.';

/**
 * The chevron at the end of a link row: the only `svg` directly in the row.
 *
 * @param control The link of the row.
 */
function chevronOf( control: HTMLElement ) {
	// The chevron has no role or text of its own to query by.
	return control.parentElement?.querySelector( ':scope > svg' ) ?? null;
}

describe( 'Item', () => {
	it( 'renders a row on its own, and a list item inside a group', () => {
		const { rerender } = render(
			<Item.LinkRow href="/zones">
				<Item.Label>Zones</Item.Label>
			</Item.LinkRow>
		);

		expect( screen.queryByRole( 'listitem' ) ).not.toBeInTheDocument();

		rerender(
			<Item.Group aria-label="Shipping">
				<Item.LinkRow href="/zones">
					<Item.Label>Zones</Item.Label>
				</Item.LinkRow>
			</Item.Group>
		);

		const list = screen.getByRole( 'list', { name: 'Shipping' } );
		expect( list.tagName ).toBe( 'UL' );
		expect( within( list ).getByRole( 'listitem' ) ).toBeInTheDocument();

		// A detached group, with a frame per row, is still one list.
		rerender(
			<Item.Group aria-label="Connectors" variant="detached">
				<Item.ContentRow>
					<Item.Label>Akismet</Item.Label>
				</Item.ContentRow>
				<Item.ContentRow>
					<Item.Label>Anthropic</Item.Label>
				</Item.ContentRow>
			</Item.Group>
		);
		expect(
			within(
				screen.getByRole( 'list', { name: 'Connectors' } )
			).getAllByRole( 'listitem' )
		).toHaveLength( 2 );
	} );

	it( 'names the row by its label, and describes it with the description and meta', () => {
		const { rerender } = render(
			<Item.LinkRow href="/card">
				<Item.Label>Card payments</Item.Label>
				<Item.Description>Accept cards at checkout.</Item.Description>
				<Item.Meta>
					<Badge intent="stable">Enabled</Badge>
				</Item.Meta>
			</Item.LinkRow>
		);

		// The control is empty and covers the row, so its name comes from
		// the label rendered beside it.
		const link = screen.getByRole( 'link', { name: 'Card payments' } );
		expect( link ).toHaveAccessibleDescription(
			'Accept cards at checkout. Enabled'
		);

		// A description removed later no longer describes the row.
		rerender(
			<Item.LinkRow href="/card">
				<Item.Label>Card payments</Item.Label>
				<Item.Meta>
					<Badge intent="stable">Enabled</Badge>
				</Item.Meta>
			</Item.LinkRow>
		);
		expect( link ).toHaveAccessibleDescription( 'Enabled' );
	} );

	it( 'exposes the label of a link or button row only as the name of its control', () => {
		render(
			<Item.ButtonRow onClick={ () => {} }>
				<Item.Label>Export presets</Item.Label>
				<Item.Description>Download the presets.</Item.Description>
			</Item.ButtonRow>
		);

		expect(
			screen.getByRole( 'button', { name: 'Export presets' } )
		).toBeInTheDocument();
		// A screen reader would otherwise read the label a second time
		// after the button.
		expect( screen.getByText( 'Export presets' ) ).toHaveAttribute(
			'aria-hidden',
			'true'
		);
		// The description stays readable on its own.
		expect(
			screen.getByText( 'Download the presets.' )
		).not.toHaveAttribute( 'aria-hidden' );
	} );

	it( 'keeps the label of a content row readable, unless the consumer hides it', () => {
		render(
			<>
				<Item.ContentRow>
					<Item.Label>Soft shadow</Item.Label>
				</Item.ContentRow>
				<Item.ContentRow>
					<Item.Label aria-hidden="true">Email updates</Item.Label>
					<Item.Actions>
						<input
							type="checkbox"
							aria-label="Email notifications"
						/>
					</Item.Actions>
				</Item.ContentRow>
			</>
		);

		expect( screen.getByText( 'Soft shadow' ) ).not.toHaveAttribute(
			'aria-hidden'
		);
		expect( screen.getByText( 'Email updates' ) ).toHaveAttribute(
			'aria-hidden',
			'true'
		);
		expect( screen.queryByRole( 'button' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
	} );

	it( 'keeps a row control and its actions as separate targets', async () => {
		const user = userEvent.setup();
		const open = vi.fn();
		const reset = vi.fn();
		render(
			<Item.ButtonRow onClick={ open }>
				<Item.Label>Background</Item.Label>
				<Item.Actions>
					<Button onClick={ reset }>Reset background color</Button>
				</Item.Actions>
			</Item.ButtonRow>
		);

		const row = screen.getByRole( 'button', { name: 'Background' } );
		const action = screen.getByRole( 'button', {
			name: 'Reset background color',
		} );

		// The row's control covers the row; it does not wrap it. Nothing
		// interactive is nested.
		expect( row ).not.toContainElement( action );
		// The consumer names the action, and the row adds nothing to it.
		expect( action ).not.toHaveAccessibleDescription();

		await user.tab();
		expect( row ).toHaveFocus();
		await user.tab();
		expect( action ).toHaveFocus();

		await user.click( action );
		expect( reset ).toHaveBeenCalledTimes( 1 );
		expect( open ).not.toHaveBeenCalled();

		await user.click( row );
		expect( open ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'gives the ref, the render prop and other props to the control, not the class name', () => {
		const ref = createRef< HTMLAnchorElement >();
		render(
			<Item.LinkRow
				ref={ ref }
				className="my-row"
				data-testid="control"
				// eslint-disable-next-line jsx-a11y/anchor-has-content -- Named by `Item.Label`.
				render={ <a href="/from-render" data-router-link="" /> }
			>
				<Item.Label>Zones</Item.Label>
			</Item.LinkRow>
		);

		const link = screen.getByRole( 'link', { name: 'Zones' } );
		expect( ref.current ).toBe( link );
		expect( link ).toHaveAttribute( 'href', '/from-render' );
		expect( link ).toHaveAttribute( 'data-router-link' );
		expect( link ).toHaveAttribute( 'data-testid', 'control' );
		expect( link ).not.toHaveClass( 'my-row' );
	} );

	it.each( [
		[ 'openInNewTab', { openInNewTab: true } ],
		[ 'target="_blank"', { target: '_blank' } ],
	] )( 'says that a link row with %s opens in a new tab', ( _, props ) => {
		render(
			<Item.LinkRow href="https://wordpress.org" { ...props }>
				<Item.Label>Documentation</Item.Label>
			</Item.LinkRow>
		);

		const link = screen.getByRole( 'link', {
			name: 'Documentation (opens in a new tab)',
		} );
		expect( link ).toHaveAttribute( 'target', '_blank' );
		expect( warning ).not.toHaveBeenCalled();
	} );

	it( 'ends a link row in a chevron, or in the new-tab arrow', () => {
		render(
			<>
				<Item.LinkRow href="/docs">
					<Item.Label>Guides</Item.Label>
				</Item.LinkRow>
				<Item.LinkRow href="https://wordpress.org" openInNewTab>
					<Item.Label>Documentation</Item.Label>
				</Item.LinkRow>
			</>
		);

		const chevron = chevronOf(
			screen.getByRole( 'link', { name: 'Guides' } )
		);
		const arrow = chevronOf(
			screen.getByRole( 'link', {
				name: 'Documentation (opens in a new tab)',
			} )
		);
		expect( chevron ).toBeInTheDocument();
		expect( arrow ).toBeInTheDocument();
		expect( arrow?.innerHTML ).not.toBe( chevron?.innerHTML );
	} );

	it( 'does not end a button row or a content row in a chevron', () => {
		render(
			<>
				<Item.ButtonRow onClick={ () => {} }>
					<Item.Label>Background</Item.Label>
				</Item.ButtonRow>
				<Item.ContentRow>
					<Item.Label>Soft shadow</Item.Label>
					<Item.Actions>
						<Button>Edit soft shadow</Button>
					</Item.Actions>
				</Item.ContentRow>
			</>
		);

		const button = screen.getByRole( 'button', { name: 'Background' } );
		const label = screen.getByText( 'Soft shadow' );
		expect( chevronOf( button ) ).toBeNull();
		expect( chevronOf( label ) ).toBeNull();
	} );

	it( 'does not say that a link row opens in a new tab when its target is another one', () => {
		render(
			<Item.LinkRow href="/docs" openInNewTab target="_self">
				<Item.Label>Documentation</Item.Label>
			</Item.LinkRow>
		);

		const link = screen.getByRole( 'link', { name: 'Documentation' } );
		expect( link ).toHaveAttribute( 'target', '_self' );
		expect( link ).not.toHaveAccessibleDescription(
			'(opens in a new tab)'
		);
	} );

	it( 'lets openInNewTab decide for a named target, as Link does', () => {
		render(
			<Item.LinkRow href="/preview" openInNewTab target="wp-preview-1">
				<Item.Label>Preview</Item.Label>
			</Item.LinkRow>
		);

		expect(
			screen.getByRole( 'link', {
				name: 'Preview (opens in a new tab)',
			} )
		).toHaveAttribute( 'target', 'wp-preview-1' );
	} );

	it( 'keeps the row named when a part renders its own element with an id', () => {
		render(
			<Item.LinkRow href="/billing">
				<Item.Label render={ <span id="consumer-label" /> }>
					Billing
				</Item.Label>
				<Item.Description render={ <span id="consumer-description" /> }>
					Invoices and receipts.
				</Item.Description>
				<Item.Meta render={ <span id="consumer-meta" /> }>
					Paid
				</Item.Meta>
			</Item.LinkRow>
		);

		const link = screen.getByRole( 'link', { name: 'Billing' } );
		expect( link ).toHaveAccessibleDescription(
			'Invoices and receipts. Paid'
		);
	} );

	it( 'lets an explicit name win over the label, as Menu does', () => {
		render(
			<Item.ButtonRow
				onClick={ () => {} }
				aria-label="Edit billing address"
			>
				<Item.Label>Edit</Item.Label>
			</Item.ButtonRow>
		);

		expect(
			screen.getByRole( 'button', { name: 'Edit billing address' } )
		).toBeInTheDocument();
	} );

	it( 'merges an explicit description with the description and meta of the row', () => {
		render(
			<>
				<span id="extra">Updated today.</span>
				<Item.LinkRow href="/card" aria-describedby="extra">
					<Item.Label>Card payments</Item.Label>
					<Item.Description>Accept cards.</Item.Description>
					<Item.Meta>Enabled</Item.Meta>
				</Item.LinkRow>
			</>
		);

		expect(
			screen.getByRole( 'link', { name: 'Card payments' } )
		).toHaveAccessibleDescription( 'Updated today. Accept cards. Enabled' );
	} );

	it( 'keeps the new-tab notice when the link row has an explicit name', () => {
		render(
			<Item.LinkRow
				href="https://wordpress.org"
				target="_blank"
				aria-label="Open billing"
				title="Invoices"
			>
				<Item.Label>Billing</Item.Label>
			</Item.LinkRow>
		);

		// The notice keeps the description that `title` would give.
		expect(
			screen.getByRole( 'link', { name: 'Open billing' } )
		).toHaveAccessibleDescription( 'Invoices (opens in a new tab)' );
	} );

	it( 'renders a row in a portal as a standalone row, not as an item of the outer group', () => {
		const portal = document.createElement( 'div' );
		document.body.appendChild( portal );

		render(
			<Item.Group aria-label="Outer">
				<Item.ContentRow>
					<Item.Label>Soft shadow</Item.Label>
					<Item.Actions>
						{ createPortal(
							<Item.ContentRow>
								<Item.Label>In a popup</Item.Label>
							</Item.ContentRow>,
							portal
						) }
					</Item.Actions>
				</Item.ContentRow>
			</Item.Group>
		);

		expect(
			within( portal ).queryByRole( 'listitem' )
		).not.toBeInTheDocument();
		portal.remove();
	} );

	it( 'keeps the id of the label of a content row, so a control can reference it', () => {
		render(
			<Item.ContentRow>
				<Item.Label id="notifications">Notifications</Item.Label>
				<Item.Actions>
					<input type="checkbox" aria-labelledby="notifications" />
				</Item.Actions>
			</Item.ContentRow>
		);

		expect(
			screen.getByRole( 'checkbox', { name: 'Notifications' } )
		).toBeInTheDocument();
	} );

	it.each( [
		[ 'an empty aria-labelledby', { 'aria-labelledby': '' } ],
		[ 'a blank aria-labelledby', { 'aria-labelledby': ' ' } ],
		[ 'a blank aria-label', { 'aria-label': ' ' } ],
	] )( 'names the row by its label when it has %s', ( _, props ) => {
		render(
			<Item.ButtonRow onClick={ () => {} } { ...props }>
				<Item.Label>Export</Item.Label>
			</Item.ButtonRow>
		);

		expect(
			screen.getByRole( 'button', { name: 'Export' } )
		).toBeInTheDocument();
	} );

	it( 'supports a disabled button row', async () => {
		const user = userEvent.setup();
		const open = vi.fn();
		render(
			<Item.ButtonRow onClick={ open } disabled>
				<Item.Label>Background</Item.Label>
			</Item.ButtonRow>
		);

		const row = screen.getByRole( 'button', { name: 'Background' } );
		// The button stays focusable, so it is disabled with ARIA.
		expect( row ).toHaveAttribute( 'aria-disabled', 'true' );

		await user.click( row );
		expect( open ).not.toHaveBeenCalled();
	} );

	it( 'hides the visual from assistive technology', () => {
		render(
			<Item.LinkRow href="/zones">
				<Item.Visual data-testid="visual">
					<span>Globe</span>
				</Item.Visual>
				<Item.Label>Zones</Item.Label>
			</Item.LinkRow>
		);

		expect( screen.getByTestId( 'visual' ) ).toHaveAttribute(
			'aria-hidden',
			'true'
		);
		expect( screen.getByRole( 'link' ) ).toHaveAccessibleName( 'Zones' );
	} );

	it( 'does not let a link row be dragged, unless the consumer allows it', () => {
		const { rerender } = render(
			<Item.LinkRow href="/billing">
				<Item.Label>Billing</Item.Label>
			</Item.LinkRow>
		);
		// Dragged, the empty link would carry no text.
		expect( screen.getByRole( 'link' ) ).toHaveAttribute(
			'draggable',
			'false'
		);

		rerender(
			<Item.LinkRow href="/billing" draggable>
				<Item.Label>Billing</Item.Label>
			</Item.LinkRow>
		);
		expect( screen.getByRole( 'link' ) ).toHaveAttribute(
			'draggable',
			'true'
		);
	} );

	it( 'leaves aria-pressed out of a button row, which has no pressed style', () => {
		render(
			// @ts-expect-error A button row has no pressed state.
			<Item.ButtonRow aria-pressed onClick={ () => {} }>
				<Item.Label>Mute</Item.Label>
			</Item.ButtonRow>
		);

		expect(
			screen.getByRole( 'button', { name: 'Mute' } )
		).not.toHaveAttribute( 'aria-pressed' );
	} );

	it( 'warns when a link or button row has no label', () => {
		render(
			<Item.LinkRow href="/zones">
				<Item.Description>Regions you ship to.</Item.Description>
			</Item.LinkRow>
		);

		expect( warning ).toHaveBeenCalledWith( LABEL_WARNING );
	} );

	it( 'warns when a link or button row loses its label', () => {
		const { rerender } = render(
			<Item.ButtonRow onClick={ () => {} }>
				<Item.Label>Export</Item.Label>
			</Item.ButtonRow>
		);
		expect( warning ).not.toHaveBeenCalled();

		rerender(
			<Item.ButtonRow onClick={ () => {} }>
				<Item.Description>Download a copy.</Item.Description>
			</Item.ButtonRow>
		);

		expect( warning ).toHaveBeenCalledWith( LABEL_WARNING );
	} );

	it.each( [
		[ 'no href and no render prop', {} ],
		// The row supplies the content, and this link has no destination
		// on purpose.
		// eslint-disable-next-line jsx-a11y/anchor-has-content, jsx-a11y/anchor-is-valid
		[ 'a render element without an href', { render: <a /> } ],
	] )( 'warns when a link row has %s', ( _, props ) => {
		render(
			<Item.LinkRow { ...props }>
				<Item.Label>Billing</Item.Label>
			</Item.LinkRow>
		);

		expect( warning ).toHaveBeenCalledWith( DESTINATION_WARNING );
	} );

	it.each( [
		// An empty `href` links to the current document.
		[ 'an empty href', { href: '' } ],
		// The row supplies the content.
		// eslint-disable-next-line jsx-a11y/anchor-has-content
		[ 'a render element with an href', { render: <a href="/billing" /> } ],
	] )( 'does not warn about a link row with %s', ( _, props ) => {
		render(
			<Item.LinkRow { ...props }>
				<Item.Label>Billing</Item.Label>
			</Item.LinkRow>
		);

		expect( warning ).not.toHaveBeenCalled();
	} );

	it( 'places the parts in reading order, whatever their order in the source', () => {
		render(
			<Item.ContentRow data-testid="row">
				<Item.Actions>
					<Button>Edit shipping zones</Button>
				</Item.Actions>
				<Item.Meta>4 zones</Item.Meta>
				<Item.Description>Regions you ship to.</Item.Description>
				<>
					<Item.Label>Shipping zones</Item.Label>
				</>
			</Item.ContentRow>
		);

		expect( screen.getByTestId( 'row' ) ).toHaveTextContent(
			'Shipping zonesRegions you ship to.4 zonesEdit shipping zones'
		);
		expect( warning ).not.toHaveBeenCalled();
	} );

	it( 'warns when a part is inside another component, where the row cannot find it', () => {
		function ShippingLabel() {
			return <Item.Label>Shipping zones</Item.Label>;
		}

		render(
			<Item.ContentRow>
				<ShippingLabel />
			</Item.ContentRow>
		);

		expect( warning ).toHaveBeenCalledWith( misplacedWarning( 'Label' ) );
	} );
} );
