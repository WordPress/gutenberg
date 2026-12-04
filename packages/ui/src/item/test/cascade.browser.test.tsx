import { expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import '@wordpress/theme/design-tokens.css';
// Keep `Item` the first component this file imports. Its stylesheet then
// loads before the stylesheet of `Text`, which is the order that exposes an
// override made from the same cascade layer.
import * as Item from '../index';
import styles from '../style.module.css';

it( 'shows the focus ring of a button row rendered as another element, under the admin outline reset', async () => {
	await render(
		<>
			<style>{ 'a, div { outline: 0; }' }</style>
			<Item.ButtonRow nativeButton={ false } render={ <div /> }>
				<Item.Label>Export</Item.Label>
			</Item.ButtonRow>
		</>
	);

	const control = screen.getByRole( 'button', { name: 'Export' } );
	control.focus();

	expect(
		parseFloat( getComputedStyle( control ).outlineWidth )
	).toBeGreaterThan( 0 );
} );

it( 'gives a plain meta value the typography of the description', async () => {
	await render(
		<div style={ { font: '18px Georgia, serif' } }>
			<Item.ContentRow>
				<Item.Label>Background</Item.Label>
				<Item.Description>
					The color behind the content.
				</Item.Description>
				<Item.Meta>Enabled</Item.Meta>
			</Item.ContentRow>
		</div>
	);

	const meta = getComputedStyle( screen.getByText( 'Enabled' ) );
	const description = getComputedStyle(
		screen.getByText( 'The color behind the content.' )
	);
	for ( const property of [
		'fontFamily',
		'fontSize',
		'lineHeight',
	] as const ) {
		expect( meta[ property ] ).toBe( description[ property ] );
	}
} );

it( 'keeps the space between the label and the meta, whatever the order of the stylesheets', async () => {
	await render(
		<Item.ContentRow>
			<Item.Label>Comments</Item.Label>
			<Item.Meta>Enabled</Item.Meta>
		</Item.ContentRow>
	);

	const meta = screen.getByText( 'Enabled' );
	const metaContentStart =
		meta.getBoundingClientRect().left +
		parseFloat( getComputedStyle( meta ).paddingInlineStart );

	expect(
		metaContentStart -
			screen.getByText( 'Comments' ).getBoundingClientRect().right
	).toBeGreaterThan( 0 );
} );

it( 'covers only its own row with the link of the row', async () => {
	// A browser can drop a copy of the link elsewhere, such as into an
	// editable field when the row is dragged there.
	await render(
		<div style={ { position: 'relative', height: 200 } }>
			<a href="/billing" className={ styles.surface }>
				Billing
			</a>
		</div>
	);

	expect(
		getComputedStyle( screen.getByRole( 'link', { name: 'Billing' } ) )
			.position
	).not.toBe( 'absolute' );
} );

it( 'keeps the media and the label in place inside an admin tree item', async () => {
	await render(
		<>
			<style>
				{
					// The admin tree styles assume that every hidden span is a Dashicon.
					'[role="treeitem"] span[aria-hidden] { display: inline; font-family: dashicons; font-size: 20px; line-height: 1; position: absolute; pointer-events: none; }'
				}
			</style>
			<div role="tree">
				<div role="treeitem" aria-selected="false">
					<Item.LinkRow href="/inside">
						<Item.Media data-testid="inside-media">
							<svg width="24" height="24" />
						</Item.Media>
						<Item.Label>Inside</Item.Label>
					</Item.LinkRow>
				</div>
			</div>
			<Item.LinkRow href="/outside">
				<Item.Media data-testid="outside-media">
					<svg width="24" height="24" />
				</Item.Media>
				<Item.Label>Outside</Item.Label>
			</Item.LinkRow>
		</>
	);

	for ( const [ inside, outside ] of [
		[ screen.getByText( 'Inside' ), screen.getByText( 'Outside' ) ],
		[
			screen.getByTestId( 'inside-media' ),
			screen.getByTestId( 'outside-media' ),
		],
	] ) {
		const actual = getComputedStyle( inside );
		const expected = getComputedStyle( outside );
		for ( const property of [
			'position',
			'display',
			'fontFamily',
			'fontSize',
			'lineHeight',
			'pointerEvents',
		] as const ) {
			expect( actual[ property ] ).toBe( expected[ property ] );
		}
	}
} );

it( 'styles the label and the description, whatever the order of the stylesheets', async () => {
	await render(
		<Item.ContentRow>
			<Item.Label>Soft shadow</Item.Label>
			<Item.Description>Used on featured images.</Item.Description>
		</Item.ContentRow>
	);

	// Both parts are a `Text`, which sets a weight of its own.
	const label = getComputedStyle( screen.getByText( 'Soft shadow' ) );
	const description = getComputedStyle(
		screen.getByText( 'Used on featured images.' )
	);

	expect( Number( label.fontWeight ) ).toBeGreaterThan(
		Number( description.fontWeight )
	);

	// `Text` resets its margin, so the gap between the two parts must not
	// be a margin.
	const labelRect = screen.getByText( 'Soft shadow' ).getBoundingClientRect();
	const descriptionText = screen.getByText( 'Used on featured images.' );
	expect(
		descriptionText.getBoundingClientRect().top +
			parseFloat( description.paddingBlockStart ) -
			labelRect.bottom
	).toBeGreaterThan( 0 );
	expect( parseFloat( description.paddingBlockStart ) ).toBeGreaterThan( 0 );
} );
