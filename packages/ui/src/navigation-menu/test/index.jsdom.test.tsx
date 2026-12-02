import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, forwardRef } from '@wordpress/element';
import * as NavigationMenu from '../index';

describe( 'NavigationMenu', () => {
	it( 'renders native navigation and current-page semantics', () => {
		render(
			<NavigationMenu.Root aria-label="Content">
				<NavigationMenu.List>
					<NavigationMenu.Item>
						<NavigationMenu.Link href="/posts" active>
							Posts
						</NavigationMenu.Link>
					</NavigationMenu.Item>
					<NavigationMenu.Item>
						<NavigationMenu.Link href="/pages">
							Pages
						</NavigationMenu.Link>
					</NavigationMenu.Item>
				</NavigationMenu.List>
			</NavigationMenu.Root>
		);

		const navigation = screen.getByRole( 'navigation', {
			name: 'Content',
		} );
		const currentLink = screen.getByRole( 'link', { name: 'Posts' } );

		expect( navigation.tagName ).toBe( 'NAV' );
		expect( screen.getByRole( 'list' ).tagName ).toBe( 'UL' );
		expect( screen.getAllByRole( 'listitem' ) ).toHaveLength( 2 );
		expect( currentLink ).toHaveAttribute( 'href', '/posts' );
		expect( currentLink ).toHaveAttribute( 'aria-current', 'page' );
		expect( currentLink ).toHaveAttribute( 'data-active' );
		expect(
			screen.getByRole( 'link', { name: 'Pages' } )
		).not.toHaveAttribute( 'aria-current' );
		expect( screen.queryByRole( 'menu' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'menuitem' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'tablist' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'tab' ) ).not.toBeInTheDocument();
	} );

	it( 'renders a prefix and suffix beside the link label', () => {
		render(
			<NavigationMenu.Root aria-label="Content">
				<NavigationMenu.List>
					<NavigationMenu.Item>
						<NavigationMenu.Link
							href="/patterns"
							prefix="Prefix"
							suffix="Suffix"
						>
							Patterns
						</NavigationMenu.Link>
					</NavigationMenu.Item>
				</NavigationMenu.List>
			</NavigationMenu.Root>
		);

		expect(
			screen.getByRole( 'link', {
				name: 'Patterns',
				description: 'Suffix',
			} )
		).toHaveAttribute( 'href', '/patterns' );
		expect( screen.getByText( 'Prefix' ) ).toBeVisible();
		expect( screen.getByText( 'Suffix' ) ).toBeVisible();
	} );

	it( 'describes items by their suffix after any existing description', () => {
		render(
			<>
				<p id="hint">Moderation queue</p>
				<NavigationMenu.Root aria-label="Content">
					<NavigationMenu.List>
						<NavigationMenu.Item>
							<NavigationMenu.Link
								href="/comments"
								aria-describedby="hint"
								suffix={ 0 }
							>
								Comments
							</NavigationMenu.Link>
						</NavigationMenu.Item>
						<NavigationMenu.Item value="tools">
							<NavigationMenu.Trigger suffix="2">
								Tools
							</NavigationMenu.Trigger>
							<NavigationMenu.Content>
								<NavigationMenu.Root orientation="vertical">
									<NavigationMenu.List>
										<NavigationMenu.Item>
											<NavigationMenu.Link href="/import">
												Import
											</NavigationMenu.Link>
										</NavigationMenu.Item>
									</NavigationMenu.List>
								</NavigationMenu.Root>
							</NavigationMenu.Content>
						</NavigationMenu.Item>
						<NavigationMenu.Item>
							<NavigationMenu.Link href="/pages">
								Pages
							</NavigationMenu.Link>
						</NavigationMenu.Item>
					</NavigationMenu.List>
				</NavigationMenu.Root>
			</>
		);

		expect(
			screen.getByRole( 'link', {
				name: 'Comments',
				description: 'Moderation queue 0',
			} )
		).toBeVisible();
		expect(
			screen.getByRole( 'button', { name: 'Tools', description: '2' } )
		).toBeVisible();
		expect(
			screen.getByRole( 'link', { name: 'Pages' } )
		).not.toHaveAttribute( 'aria-describedby' );
	} );

	it( 'marks a trigger whose flyout contains the current page', () => {
		render(
			<NavigationMenu.Root aria-label="Content">
				<NavigationMenu.List>
					<NavigationMenu.Item value="templates">
						<NavigationMenu.Trigger active>
							Templates
						</NavigationMenu.Trigger>
						<NavigationMenu.Content>
							<NavigationMenu.Root orientation="vertical">
								<NavigationMenu.List>
									<NavigationMenu.Item>
										<NavigationMenu.Link
											href="/archive"
											active
										>
											Archive
										</NavigationMenu.Link>
									</NavigationMenu.Item>
								</NavigationMenu.List>
							</NavigationMenu.Root>
						</NavigationMenu.Content>
					</NavigationMenu.Item>
					<NavigationMenu.Item value="tools">
						<NavigationMenu.Trigger>Tools</NavigationMenu.Trigger>
						<NavigationMenu.Content>
							<NavigationMenu.Root orientation="vertical">
								<NavigationMenu.List>
									<NavigationMenu.Item>
										<NavigationMenu.Link href="/import">
											Import
										</NavigationMenu.Link>
									</NavigationMenu.Item>
								</NavigationMenu.List>
							</NavigationMenu.Root>
						</NavigationMenu.Content>
					</NavigationMenu.Item>
				</NavigationMenu.List>
			</NavigationMenu.Root>
		);

		expect(
			screen.getByRole( 'button', { name: 'Templates', current: true } )
		).toHaveAttribute( 'aria-expanded', 'false' );
		expect(
			screen.getByRole( 'button', { name: 'Tools', current: false } )
		).toBeVisible();
	} );

	it( 'keeps one navigation landmark while nested flyouts are open', async () => {
		const user = userEvent.setup();
		render(
			<NavigationMenu.Root aria-label="Editor">
				<NavigationMenu.List>
					<NavigationMenu.Item value="appearance">
						<NavigationMenu.Trigger>
							Appearance
						</NavigationMenu.Trigger>
						<NavigationMenu.Content>
							<NavigationMenu.Root orientation="vertical">
								<NavigationMenu.List>
									<NavigationMenu.Item value="design">
										<NavigationMenu.Trigger>
											Design
										</NavigationMenu.Trigger>
										<NavigationMenu.Content>
											<NavigationMenu.Root orientation="vertical">
												<NavigationMenu.List>
													<NavigationMenu.Item>
														<NavigationMenu.Link href="/themes">
															Themes
														</NavigationMenu.Link>
													</NavigationMenu.Item>
												</NavigationMenu.List>
											</NavigationMenu.Root>
										</NavigationMenu.Content>
									</NavigationMenu.Item>
								</NavigationMenu.List>
								<NavigationMenu.Popup />
							</NavigationMenu.Root>
						</NavigationMenu.Content>
					</NavigationMenu.Item>
				</NavigationMenu.List>
				<NavigationMenu.Popup />
			</NavigationMenu.Root>
		);

		await user.click(
			screen.getByRole( 'button', { name: 'Appearance' } )
		);
		await user.click(
			await screen.findByRole( 'button', { name: 'Design' } )
		);

		expect(
			await screen.findByRole( 'link', { name: 'Themes' } )
		).toBeVisible();
		expect(
			screen.getByRole( 'button', { name: 'Design' } )
		).toHaveAttribute( 'aria-expanded', 'true' );
		expect( screen.getAllByRole( 'navigation' ) ).toEqual( [
			screen.getByRole( 'navigation', { name: 'Editor' } ),
		] );
	} );

	it( 'supports links that open in a new tab', () => {
		render(
			<NavigationMenu.Root aria-label="Content">
				<NavigationMenu.List>
					<NavigationMenu.Item>
						<NavigationMenu.Link
							href="https://wordpress.org"
							openInNewTab
							rel="nofollow"
						>
							WordPress.org
						</NavigationMenu.Link>
					</NavigationMenu.Item>
				</NavigationMenu.List>
			</NavigationMenu.Root>
		);

		// The label and indicator are joined by a no-break space.
		const link = screen.getByRole( 'link', {
			name: /^WordPress\.org\s\(opens in a new tab\)$/,
		} );

		expect( link ).toHaveAttribute( 'target', '_blank' );
		expect( link ).toHaveAttribute( 'rel', 'nofollow' );
	} );

	it( 'passes native and accessible props through router composition', () => {
		const routerRef = createRef< HTMLAnchorElement >();
		const RouterLink = forwardRef<
			HTMLAnchorElement,
			React.ComponentProps< 'a' >
		>( function UnforwardedRouterLink( { children, ...props }, ref ) {
			return (
				<a ref={ ref } data-router-link="true" { ...props }>
					{ children }
				</a>
			);
		} );

		render(
			<NavigationMenu.Root aria-label="Content">
				<NavigationMenu.List>
					<NavigationMenu.Item>
						<NavigationMenu.Link
							ref={ routerRef }
							href="/posts"
							active
							render={ <RouterLink /> }
						>
							Posts
						</NavigationMenu.Link>
					</NavigationMenu.Item>
				</NavigationMenu.List>
			</NavigationMenu.Root>
		);

		const link = screen.getByRole( 'link', { name: 'Posts' } );

		expect( link ).toHaveAttribute( 'data-router-link', 'true' );
		expect( link ).toHaveAttribute( 'href', '/posts' );
		expect( link ).toHaveAttribute( 'aria-current', 'page' );
		expect( routerRef.current ).toBe( link );
	} );

	it( 'warns about invalid authoring relationships in development', async () => {
		expect.hasAssertions();
		render(
			<NavigationMenu.Root>
				<NavigationMenu.List>
					<NavigationMenu.Item value="duplicate">
						<NavigationMenu.Link href="/one" active>
							One
						</NavigationMenu.Link>
					</NavigationMenu.Item>
					<NavigationMenu.Item value="duplicate">
						<NavigationMenu.Link href="/two" active>
							Two
						</NavigationMenu.Link>
					</NavigationMenu.Item>
					<NavigationMenu.Item value="unpaired">
						<NavigationMenu.Trigger>
							Unpaired
						</NavigationMenu.Trigger>
					</NavigationMenu.Item>
					<NavigationMenu.Item value="unrooted">
						<NavigationMenu.Trigger>
							Unrooted
						</NavigationMenu.Trigger>
						<NavigationMenu.Content keepMounted>
							<NavigationMenu.Link href="/three">
								Three
							</NavigationMenu.Link>
						</NavigationMenu.Content>
					</NavigationMenu.Item>
				</NavigationMenu.List>
				<NavigationMenu.Popup />
			</NavigationMenu.Root>
		);

		await waitFor( () => {
			expect( console ).toHaveWarnedWith(
				'NavigationMenu: Trigger requires corresponding Content in the same Item.'
			);
		} );
		expect( console ).toHaveWarnedWith(
			'NavigationMenu: Content requires a nested Root with orientation="vertical" around its parts.'
		);
		expect( console ).toHaveWarnedWith(
			'NavigationMenu: Outer Root requires an accessible name through aria-label or aria-labelledby.'
		);
		expect( console ).toHaveWarnedWith(
			'NavigationMenu: Only one Link in the same Root should be active.'
		);
		expect( console ).toHaveWarnedWith(
			'NavigationMenu: Item values must be unique within the same Root.'
		);
	} );

	it( 'requires href and owns aria-current at the type level', () => {
		// @ts-expect-error Navigation destinations require a real href.
		const missingHref = <NavigationMenu.Link>Posts</NavigationMenu.Link>;
		const explicitCurrentProps = {
			href: '/posts',
			// @ts-expect-error Current-page state is controlled with active.
			'aria-current': 'step',
		} satisfies React.ComponentProps< typeof NavigationMenu.Link >;

		expect( missingHref ).toBeDefined();
		expect( explicitCurrentProps ).toBeDefined();
	} );

	it( 'supports custom portal, positioner, and arrow slots', async () => {
		const user = userEvent.setup();
		const containerRef = createRef< HTMLDivElement >();

		render(
			<div>
				<div ref={ containerRef } data-testid="portal-container" />
				<NavigationMenu.Root aria-label="Content">
					<NavigationMenu.List>
						<NavigationMenu.Item value="appearance">
							<NavigationMenu.Trigger>
								Appearance
							</NavigationMenu.Trigger>
							<NavigationMenu.Content>
								<NavigationMenu.Root orientation="vertical">
									<NavigationMenu.List>
										<NavigationMenu.Item>
											<NavigationMenu.Link href="/themes">
												Themes
											</NavigationMenu.Link>
										</NavigationMenu.Item>
									</NavigationMenu.List>
								</NavigationMenu.Root>
							</NavigationMenu.Content>
						</NavigationMenu.Item>
					</NavigationMenu.List>
					<NavigationMenu.Popup
						portal={
							<NavigationMenu.Portal container={ containerRef } />
						}
						positioner={
							<NavigationMenu.Positioner data-testid="positioner" />
						}
					>
						<NavigationMenu.Arrow data-testid="arrow" />
					</NavigationMenu.Popup>
				</NavigationMenu.Root>
			</div>
		);

		await user.click(
			screen.getByRole( 'button', { name: 'Appearance' } )
		);
		await screen.findByRole( 'link', { name: 'Themes' } );

		const portalContainer = screen.getByTestId( 'portal-container' );
		expect( portalContainer ).toContainElement(
			screen.getByTestId( 'positioner' )
		);
		expect( screen.getByTestId( 'arrow' ) ).toBeVisible();
	} );
} );
