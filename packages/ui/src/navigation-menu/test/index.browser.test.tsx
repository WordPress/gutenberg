import {
	afterEach,
	describe,
	expect,
	it,
	vi,
	type MockedFunction,
} from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import { useState } from '@wordpress/element';
import { isRTL } from '@wordpress/i18n';
import { archive, brush, dashboard, layout, pages } from '@wordpress/icons';
import '@wordpress/theme/design-tokens.css';
import { Icon } from '../../icon';
import { VisuallyHidden } from '../../visually-hidden';
import * as NavigationMenu from '../index';

vi.mock( import( '@wordpress/i18n' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	isRTL: vi.fn( () => false ),
} ) );

const mockedIsRTL = isRTL as MockedFunction< typeof isRTL >;

afterEach( async () => {
	mockedIsRTL.mockReturnValue( false );
	await page.viewport( 1280, 720 );
} );

function rect( element: Element ) {
	return element.getBoundingClientRect();
}

function getPart( element: Element, selector: string ) {
	const part = element.querySelector( selector );
	if ( ! part ) {
		throw new Error( `Expected ${ selector } inside the item.` );
	}
	return part;
}

const LABEL = '[data-wp-ui-navigation-item-label]';
const PREFIX = '[data-wp-ui-item-layout-prefix]';
const SUFFIX = '[data-wp-ui-item-layout-suffix]';
const TRAILING = '[data-wp-ui-item-layout-trailing]';

function AppearanceLinks( { closeOnClick = false } ) {
	return (
		<NavigationMenu.Root orientation="vertical">
			<NavigationMenu.List>
				<NavigationMenu.Item>
					<NavigationMenu.Link
						href="#themes"
						closeOnClick={ closeOnClick }
						prefix={ <Icon icon={ archive } size={ 16 } /> }
						suffix="12"
					>
						Themes
					</NavigationMenu.Link>
				</NavigationMenu.Item>
				<NavigationMenu.Item>
					<NavigationMenu.Link href="#patterns">
						Patterns
					</NavigationMenu.Link>
				</NavigationMenu.Item>
				<NavigationMenu.Item>
					<NavigationMenu.Link
						href="https://wordpress.org"
						openInNewTab
					>
						WordPress.org
					</NavigationMenu.Link>
				</NavigationMenu.Item>
			</NavigationMenu.List>
		</NavigationMenu.Root>
	);
}

function FlyoutNavigation( {
	popup = <NavigationMenu.Popup />,
}: {
	popup?: React.ReactNode;
} ) {
	return (
		<NavigationMenu.Root aria-label="Editor">
			<NavigationMenu.List>
				<NavigationMenu.Item>
					<NavigationMenu.Link
						href="#dashboard"
						prefix={ <Icon icon={ dashboard } /> }
					>
						Dashboard
					</NavigationMenu.Link>
				</NavigationMenu.Item>
				<NavigationMenu.Item value="appearance">
					<NavigationMenu.Trigger>Appearance</NavigationMenu.Trigger>
					<NavigationMenu.Content>
						<AppearanceLinks />
					</NavigationMenu.Content>
				</NavigationMenu.Item>
				<NavigationMenu.Item value="tools">
					<NavigationMenu.Trigger prefix={ <Icon icon={ brush } /> }>
						Tools
					</NavigationMenu.Trigger>
					<NavigationMenu.Content>
						<NavigationMenu.Root orientation="vertical">
							<NavigationMenu.List>
								<NavigationMenu.Item>
									<NavigationMenu.Link href="#import">
										Import
									</NavigationMenu.Link>
								</NavigationMenu.Item>
							</NavigationMenu.List>
						</NavigationMenu.Root>
					</NavigationMenu.Content>
				</NavigationMenu.Item>
				<NavigationMenu.Item>
					<NavigationMenu.Link
						href="#comments"
						active
						suffix={
							<>
								3<VisuallyHidden> comments</VisuallyHidden>
							</>
						}
					>
						Comments
					</NavigationMenu.Link>
				</NavigationMenu.Item>
			</NavigationMenu.List>
			{ popup }
		</NavigationMenu.Root>
	);
}

function TwoLevelNavigation() {
	return (
		<NavigationMenu.Root aria-label="Editor">
			<NavigationMenu.List>
				<NavigationMenu.Item value="appearance">
					<NavigationMenu.Trigger>Appearance</NavigationMenu.Trigger>
					<NavigationMenu.Content>
						<NavigationMenu.Root orientation="vertical">
							<NavigationMenu.List>
								<NavigationMenu.Item>
									<NavigationMenu.Link href="#site">
										Site
									</NavigationMenu.Link>
								</NavigationMenu.Item>
								<NavigationMenu.Item value="design">
									<NavigationMenu.Trigger>
										Design
									</NavigationMenu.Trigger>
									<NavigationMenu.Content>
										<AppearanceLinks />
									</NavigationMenu.Content>
								</NavigationMenu.Item>
							</NavigationMenu.List>
							<NavigationMenu.Popup>
								<NavigationMenu.Arrow data-testid="nested-arrow" />
							</NavigationMenu.Popup>
						</NavigationMenu.Root>
					</NavigationMenu.Content>
				</NavigationMenu.Item>
			</NavigationMenu.List>
			<NavigationMenu.Popup>
				<NavigationMenu.Arrow />
			</NavigationMenu.Popup>
		</NavigationMenu.Root>
	);
}

function VerticalNavigation() {
	return (
		<NavigationMenu.Root aria-label="Design" orientation="vertical">
			<NavigationMenu.List>
				<NavigationMenu.Item>
					<NavigationMenu.Link
						href="#pages"
						prefix={ <Icon icon={ pages } /> }
						suffix="7"
					>
						Pages
					</NavigationMenu.Link>
				</NavigationMenu.Item>
				<NavigationMenu.Item value="templates">
					<NavigationMenu.Trigger
						active
						prefix={ <Icon icon={ layout } /> }
						suffix="12"
					>
						Templates
					</NavigationMenu.Trigger>
					<NavigationMenu.Content>
						<NavigationMenu.Root orientation="vertical">
							<NavigationMenu.List>
								<NavigationMenu.Item>
									<NavigationMenu.Link href="#single">
										Single
									</NavigationMenu.Link>
								</NavigationMenu.Item>
								<NavigationMenu.Item>
									<NavigationMenu.Link href="#archive" active>
										Archive
									</NavigationMenu.Link>
								</NavigationMenu.Item>
							</NavigationMenu.List>
						</NavigationMenu.Root>
					</NavigationMenu.Content>
				</NavigationMenu.Item>
			</NavigationMenu.List>
			<NavigationMenu.Popup>
				<NavigationMenu.Arrow />
			</NavigationMenu.Popup>
		</NavigationMenu.Root>
	);
}

describe( 'NavigationMenu', () => {
	it( 'lays out flyout links as full-width rows', async () => {
		await render( <FlyoutNavigation /> );

		await userEvent.click(
			page.getByRole( 'button', { name: 'Appearance' } )
		);
		await expect
			.element( page.getByRole( 'link', { name: 'Patterns' } ) )
			.toBeVisible();

		const widths = [ 'Themes', 'Patterns', /WordPress.org/ ].map(
			( name ) =>
				rect( page.getByRole( 'link', { name } ).element() ).width
		);
		for ( const width of widths ) {
			expect( width ).toBeGreaterThanOrEqual( 160 );
		}
		expect( Math.max( ...widths ) - Math.min( ...widths ) ).toBeLessThan(
			1
		);
	} );

	it( 'uses symmetric inline spacing for top-level links', async () => {
		await render(
			<NavigationMenu.Root aria-label="Editor">
				<NavigationMenu.List>
					<NavigationMenu.Item>
						<NavigationMenu.Link href="#posts">
							Posts
						</NavigationMenu.Link>
					</NavigationMenu.Item>
				</NavigationMenu.List>
			</NavigationMenu.Root>
		);

		const link = page.getByRole( 'link', { name: 'Posts' } ).element();
		const linkRect = rect( link );
		const contentRect = rect( link.firstElementChild! );

		expect( linkRect.height ).toBe( 32 );
		expect( linkRect.width ).toBeGreaterThanOrEqual( 32 );
		expect(
			Math.abs(
				contentRect.left -
					linkRect.left -
					( linkRect.right - contentRect.right )
			)
		).toBeLessThan( 1 );
	} );

	it( 'uses compact spacing between a top-level trigger label and chevron', async () => {
		await render( <FlyoutNavigation /> );

		const trigger = page
			.getByRole( 'button', { name: 'Appearance' } )
			.element();

		expect( getComputedStyle( trigger ).paddingInlineStart ).toBe( '0px' );
		// The down chevron is cropped to its glyph, so a spacing token sets
		// the gap.
		expect(
			getComputedStyle( getPart( trigger, TRAILING ) ).marginInlineStart
		).toBe( '4px' );
	} );

	it( 'tightens the start padding of top-level items with an icon', async () => {
		await render( <FlyoutNavigation /> );

		for ( const item of [
			page.getByRole( 'link', { name: 'Dashboard' } ).element(),
			page.getByRole( 'button', { name: 'Tools' } ).element(),
		] ) {
			const itemRect = rect( item );
			const icon = getPart( item, `${ PREFIX } svg` );
			const label = getPart( item, LABEL );

			expect( itemRect.height ).toBe( 32 );
			expect( rect( icon ).left - itemRect.left ).toBe( 4 );
			expect( rect( label ).left - rect( icon ).right ).toBeCloseTo(
				4,
				0
			);
			expect( getComputedStyle( icon ).color ).toBe(
				getComputedStyle( label ).color
			);
		}
	} );

	it( 'keeps top-level counts at regular weight on the current page', async () => {
		await render( <FlyoutNavigation /> );

		const link = page.getByRole( 'link', { name: 'Comments' } ).element();
		const label = getComputedStyle( getPart( link, LABEL ) );
		const suffix = getComputedStyle( getPart( link, SUFFIX ) );

		expect( link ).toHaveAttribute( 'aria-current', 'page' );
		expect( label.fontWeight ).toBe( '600' );
		expect( suffix.fontWeight ).toBe( '400' );
		expect( suffix.fontVariantNumeric ).toBe( 'tabular-nums' );
		// On the highlighted background, the count takes the item color,
		// since the weak color lacks contrast there.
		expect( suffix.color ).toBe( label.color );
	} );

	it( 'sizes the positioner to the flyout and points the arrow at the trigger', async () => {
		await render(
			<div style={ { paddingBlockStart: 240 } }>
				<FlyoutNavigation
					popup={
						<NavigationMenu.Popup
							positioner={
								<NavigationMenu.Positioner
									side="top"
									align="center"
									sideOffset={ 12 }
								/>
							}
						>
							<NavigationMenu.Arrow data-testid="arrow" />
						</NavigationMenu.Popup>
					}
				/>
			</div>
		);

		const trigger = page.getByRole( 'button', { name: 'Appearance' } );
		await userEvent.click( trigger );
		const arrow = page.getByTestId( 'arrow' );
		await expect.element( arrow ).toHaveAttribute( 'data-side', 'top' );
		await expect
			.element( page.getByRole( 'link', { name: 'Patterns' } ) )
			.toBeVisible();

		// Base UI positions the positioner, so it must take the popup's size.
		// A 0x0 positioner misplaces centered flyouts and their arrows.
		const popup = arrow.element().parentElement!;
		// The popup's theme provider wraps it inside the positioner.
		const positioner = popup.parentElement!.parentElement!;
		await expect
			.poll( () => {
				const { width, height } = rect( positioner );
				return [ width, height ];
			} )
			.toEqual( [ rect( popup ).width, rect( popup ).height ] );

		const triggerRect = rect( trigger.element() );
		const arrowRect = rect( getPart( arrow.element(), 'svg' ) );
		expect(
			arrowRect.left +
				arrowRect.width / 2 -
				( triggerRect.left + triggerRect.width / 2 )
		).toBeCloseTo( 0, 0 );
	} );

	it( 'keeps suffixes at the end of vertical rows', async () => {
		await render( <VerticalNavigation /> );

		const pagesLink = page.getByRole( 'link', { name: 'Pages' } ).element();
		const templates = page
			.getByRole( 'button', { name: 'Templates' } )
			.element();
		const suffixEnd = ( item: Element ) =>
			rect( item ).right - rect( getPart( item, SUFFIX ) ).right;
		const chevron = rect( getPart( templates, `${ TRAILING } svg` ) );

		expect( rect( getPart( pagesLink, SUFFIX ) ).left ).toBeGreaterThan(
			rect( getPart( pagesLink, LABEL ) ).right
		);
		expect( chevron.left ).toBeGreaterThanOrEqual(
			rect( getPart( templates, SUFFIX ) ).right
		);
		expect( rect( templates ).right - chevron.right ).toBeCloseTo( 4, 0 );
		// Items without a chevron hold its space, so the counts line up.
		expect( suffixEnd( pagesLink ) ).toBeCloseTo(
			suffixEnd( templates ),
			0
		);
	} );

	it( 'opens vertical flyouts beside the trigger, level with its first item', async () => {
		await render( <VerticalNavigation /> );

		const templates = page.getByRole( 'button', { name: 'Templates' } );
		await userEvent.click( templates );
		const single = page.getByRole( 'link', { name: 'Single' } );
		await expect.element( single ).toBeVisible();

		const triggerRect = rect( templates.element() );
		await expect
			.poll( () => rect( single.element() ).left )
			.toBeGreaterThan( triggerRect.right );
		// The flyout moves up by its border and padding, so its first item
		// lines up with the trigger.
		await expect
			.poll( () => Math.round( rect( single.element() ).top ) )
			.toBe( Math.round( triggerRect.top ) );
	} );

	it( 'keeps the flyout open while moving from its trigger to its popup', async () => {
		await render( <FlyoutNavigation /> );

		const trigger = page.getByRole( 'button', { name: 'Appearance' } );
		await userEvent.hover( trigger );
		const link = page.getByRole( 'link', { name: 'Patterns' } );
		await expect.element( link ).toBeVisible();
		await userEvent.hover( link );

		await expect
			.element( trigger )
			.toHaveAttribute( 'aria-expanded', 'true' );
	} );

	it( 'closes the flyout when a link that closes on click is activated', async () => {
		function ControlledNavigation() {
			const [ value, setValue ] = useState< string | null >( null );

			return (
				<NavigationMenu.Root
					aria-label="Editor"
					value={ value }
					onValueChange={ setValue }
				>
					<NavigationMenu.List>
						<NavigationMenu.Item value="appearance">
							<NavigationMenu.Trigger>
								Appearance
							</NavigationMenu.Trigger>
							<NavigationMenu.Content>
								<AppearanceLinks closeOnClick />
							</NavigationMenu.Content>
						</NavigationMenu.Item>
					</NavigationMenu.List>
					<NavigationMenu.Popup />
				</NavigationMenu.Root>
			);
		}
		await render( <ControlledNavigation /> );

		const trigger = page.getByRole( 'button', { name: 'Appearance' } );
		await expect
			.element( trigger )
			.toHaveAttribute( 'aria-expanded', 'false' );
		await userEvent.click( trigger );
		await userEvent.click( page.getByRole( 'link', { name: 'Themes' } ) );

		await expect
			.element( trigger )
			.toHaveAttribute( 'aria-expanded', 'false' );
	} );

	it( 'settles switched flyout content without a residual translation', async () => {
		await render( <FlyoutNavigation /> );

		await userEvent.click(
			page.getByRole( 'button', { name: 'Appearance' } )
		);
		await userEvent.hover( page.getByRole( 'button', { name: 'Tools' } ) );
		const importLink = page.getByRole( 'link', { name: 'Import' } );
		await expect.element( importLink ).toBeVisible();

		const content = importLink
			.element()
			.closest( '[data-activation-direction]' )!;
		await expect
			.poll( () => getComputedStyle( content ).translate )
			.toBe( '0px' );

		const popupTransition = getComputedStyle(
			content.parentElement!.parentElement!
		).transitionProperty;
		expect( popupTransition ).toContain( 'width' );
		expect( popupTransition ).toContain( 'height' );
	} );

	it( 'keeps long and tall flyout content within the viewport', async () => {
		await page.viewport( 320, 320 );
		await render(
			<NavigationMenu.Root aria-label="Editor">
				<NavigationMenu.List>
					<NavigationMenu.Item value="destinations">
						<NavigationMenu.Trigger>
							Destinations
						</NavigationMenu.Trigger>
						<NavigationMenu.Content>
							<NavigationMenu.Root orientation="vertical">
								<NavigationMenu.List>
									{ Array.from(
										{ length: 20 },
										( _, index ) => (
											<NavigationMenu.Item key={ index }>
												<NavigationMenu.Link
													href={ `#destination-${ index }` }
												>
													{ index === 3
														? 'A deliberately long translated navigation destination'
														: `Destination ${ index + 1 }` }
												</NavigationMenu.Link>
											</NavigationMenu.Item>
										)
									) }
								</NavigationMenu.List>
							</NavigationMenu.Root>
						</NavigationMenu.Content>
					</NavigationMenu.Item>
				</NavigationMenu.List>
				<NavigationMenu.Popup />
			</NavigationMenu.Root>
		);

		await userEvent.click(
			page.getByRole( 'button', { name: 'Destinations' } )
		);
		const longLink = page.getByRole( 'link', {
			name: 'A deliberately long translated navigation destination',
		} );
		await expect.element( longLink ).toBeVisible();
		await expect
			.poll( () => {
				const { left, right } = rect( longLink.element() );
				return left >= 0 && right <= 320;
			} )
			.toBe( true );

		const lastLink = page.getByRole( 'link', { name: 'Destination 20' } );
		lastLink.element().scrollIntoView( { block: 'nearest' } );
		await expect.element( lastLink ).toBeInViewport();
	} );

	it( 'keeps nested flyout chevrons pointing inline when open', async () => {
		await render( <TwoLevelNavigation /> );

		await userEvent.click(
			page.getByRole( 'button', { name: 'Appearance' } )
		);
		const nestedTrigger = page.getByRole( 'button', { name: 'Design' } );
		const chevron = () => getPart( nestedTrigger.element(), 'svg' );

		await expect.element( nestedTrigger ).toBeVisible();
		expect( getComputedStyle( chevron() ).rotate ).toBe( '0deg' );
		await userEvent.click( nestedTrigger );
		await expect
			.element( nestedTrigger )
			.toHaveAttribute( 'aria-expanded', 'true' );
		expect( getComputedStyle( chevron() ).rotate ).toBe( '0deg' );
	} );

	it( 'closes nested flyouts one level at a time with Escape', async () => {
		await render( <TwoLevelNavigation /> );

		const outerTrigger = page.getByRole( 'button', { name: 'Appearance' } );
		outerTrigger.element().focus();
		await userEvent.keyboard( '{Enter}' );
		await userEvent.tab();
		await expect
			.element( page.getByRole( 'link', { name: 'Site' } ) )
			.toHaveFocus();

		await userEvent.tab();
		const nestedTrigger = page.getByRole( 'button', { name: 'Design' } );
		await expect.element( nestedTrigger ).toHaveFocus();
		await userEvent.keyboard( '{Enter}' );
		await userEvent.tab();
		await expect
			.element( page.getByRole( 'link', { name: 'Themes' } ) )
			.toHaveFocus();

		await userEvent.keyboard( '{Escape}' );
		await expect.element( nestedTrigger ).toHaveFocus();
		await expect
			.element( nestedTrigger )
			.toHaveAttribute( 'aria-expanded', 'false' );
		await expect
			.element( outerTrigger )
			.toHaveAttribute( 'aria-expanded', 'true' );

		await userEvent.keyboard( '{Escape}' );
		await expect.element( outerTrigger ).toHaveFocus();
		await expect
			.element( outerTrigger )
			.toHaveAttribute( 'aria-expanded', 'false' );
	} );

	it( 'keeps the new-tab indicator on the line of the last word', async () => {
		await render(
			<div style={ { width: 120 } }>
				<NavigationMenu.Root
					aria-label="Resources"
					orientation="vertical"
				>
					<NavigationMenu.List>
						<NavigationMenu.Item>
							<NavigationMenu.Link
								href="https://wordpress.org/documentation"
								openInNewTab
							>
								Documentation guides
							</NavigationMenu.Link>
						</NavigationMenu.Item>
					</NavigationMenu.List>
				</NavigationMenu.Root>
			</div>
		);

		const indicator = page
			.getByRole( 'img', { name: '(opens in a new tab)' } )
			.element();
		const label = getPart(
			page
				.getByRole( 'link', { name: /Documentation guides/ } )
				.element(),
			LABEL
		);
		const textNode = Array.from( label.childNodes ).find( ( node ) =>
			node.textContent?.includes( 'guides' )
		)!;
		const lastWord = document.createRange();
		const start = textNode.textContent!.indexOf( 'guides' );
		lastWord.setStart( textNode, start );
		lastWord.setEnd( textNode, start + 'guides'.length );
		const lastWordRect = lastWord.getBoundingClientRect();
		const indicatorRect = rect( indicator );

		// The label wraps, and the indicator follows its last word.
		expect( lastWordRect.top ).toBeGreaterThan( rect( label ).top );
		expect(
			Math.abs( indicatorRect.bottom - lastWordRect.bottom )
		).toBeLessThan( 4 );
		expect( indicatorRect.left ).toBeGreaterThan( lastWordRect.right );
	} );

	it( 'keeps right-to-left direction in portaled flyouts', async () => {
		mockedIsRTL.mockReturnValue( true );
		await render(
			<div dir="rtl">
				<TwoLevelNavigation />
			</div>
		);

		await userEvent.click(
			page.getByRole( 'button', { name: 'Appearance' } )
		);
		const nestedTrigger = page.getByRole( 'button', { name: 'Design' } );
		await expect.element( nestedTrigger ).toBeVisible();
		expect( getComputedStyle( nestedTrigger.element() ).direction ).toBe(
			'rtl'
		);
		expect(
			getComputedStyle( getPart( nestedTrigger.element(), 'svg' ) ).rotate
		).toBe( '180deg' );

		await userEvent.click( nestedTrigger );
		const themes = page.getByRole( 'link', { name: 'Themes' } );
		await expect.element( themes ).toBeVisible();
		const link = themes.element();
		const label = rect( getPart( link, LABEL ) );

		expect( getComputedStyle( link ).direction ).toBe( 'rtl' );
		const nestedArrow = page.getByTestId( 'nested-arrow' ).element();
		expect( nestedArrow ).toHaveAttribute( 'data-side', 'inline-end' );
		expect( getComputedStyle( nestedArrow ).rotate ).toBe( '90deg' );
		expect( rect( getPart( link, PREFIX ) ).left ).toBeGreaterThan(
			label.left
		);
		expect( rect( getPart( link, SUFFIX ) ).left ).toBeLessThan(
			label.left
		);
	} );
} );
