import { expect, test } from '@playwright/test';
import { gotoStoryId } from '../utils';

test.describe( 'NavigationMenu', () => {
	test( 'lays out flyout links as full-width rows', async ( { page } ) => {
		await gotoStoryId(
			page,
			'design-system-components-navigationmenu--flyout-navigation'
		);

		await page.getByRole( 'button', { name: 'Appearance' } ).click();

		const linkBoxes = await Promise.all(
			[ 'Themes', 'Patterns', 'WordPress.org' ].map( async ( name ) =>
				page
					.getByRole( 'link', { name: new RegExp( name ) } )
					.boundingBox()
			)
		);

		for ( const box of linkBoxes ) {
			expect( box ).not.toBeNull();
			expect( box?.width ).toBeGreaterThanOrEqual( 160 );
		}

		const widths = linkBoxes.map( ( box ) => box?.width ?? 0 );
		expect( Math.max( ...widths ) - Math.min( ...widths ) ).toBeLessThan(
			1
		);
	} );

	test( 'uses symmetric inline spacing for top-level links', async ( {
		page,
	} ) => {
		await gotoStoryId(
			page,
			'design-system-components-navigationmenu--flat-navigation'
		);

		const postsLink = page.getByRole( 'link', { name: 'Posts' } );
		await expect( postsLink ).toBeVisible();
		const dimensions = await postsLink.evaluate( ( link ) => {
			const content = link.firstElementChild;
			if ( ! content ) {
				return null;
			}

			const linkRect = link.getBoundingClientRect();
			const contentRect = content.getBoundingClientRect();

			return {
				height: linkRect.height,
				leftInset: contentRect.left - linkRect.left,
				rightInset: linkRect.right - contentRect.right,
				width: linkRect.width,
			};
		} );

		expect( dimensions ).not.toBeNull();
		expect( dimensions?.width ).toBeGreaterThanOrEqual( 32 );
		expect( dimensions?.height ).toBe( 32 );
		expect(
			Math.abs(
				( dimensions?.leftInset ?? 0 ) - ( dimensions?.rightInset ?? 0 )
			)
		).toBeLessThan( 1 );
	} );

	test( 'uses compact spacing between a top-level trigger label and chevron', async ( {
		page,
	} ) => {
		await gotoStoryId(
			page,
			'design-system-components-navigationmenu--flyout-navigation'
		);

		const trigger = page.getByRole( 'button', { name: 'Appearance' } );
		const spacing = await trigger.evaluate( ( element ) => {
			const trailing = element.querySelector(
				'[data-wp-ui-item-layout-muted]'
			);

			if ( ! trailing ) {
				return null;
			}

			return {
				paddingInlineStart:
					getComputedStyle( element ).paddingInlineStart,
				trailingMarginInlineStart:
					getComputedStyle( trailing ).marginInlineStart,
			};
		} );

		expect( spacing ).not.toBeNull();
		expect( spacing?.paddingInlineStart ).toBe( '0px' );
		// The down chevron is cropped to its glyph, so a spacing token sets
		// the gap.
		expect( spacing?.trailingMarginInlineStart ).toBe( '4px' );
	} );

	test( 'tightens the start padding of top-level items with an icon', async ( {
		page,
	} ) => {
		await gotoStoryId(
			page,
			'design-system-components-navigationmenu--with-icons'
		);

		for ( const item of [
			page.getByRole( 'link', { name: 'Dashboard' } ),
			page.getByRole( 'button', { name: 'Appearance' } ),
		] ) {
			const layout = await item.evaluate( ( element ) => {
				const icon = element.querySelector(
					'[data-wp-ui-item-layout-prefix] svg'
				);
				const label = element.querySelector(
					'[data-wp-ui-navigation-item-label]'
				);

				if ( ! icon || ! label ) {
					return null;
				}

				const itemRect = element.getBoundingClientRect();
				const iconRect = icon.getBoundingClientRect();
				const labelRect = label.getBoundingClientRect();

				return {
					height: itemRect.height,
					iconInset: iconRect.left - itemRect.left,
					iconGap: labelRect.left - iconRect.right,
					iconColor: getComputedStyle( icon ).color,
					labelColor: getComputedStyle( label ).color,
				};
			} );

			expect( layout ).not.toBeNull();
			expect( layout?.height ).toBe( 32 );
			expect( layout?.iconInset ).toBe( 4 );
			expect( layout?.iconGap ).toBeCloseTo( 4, 0 );
			expect( layout?.iconColor ).toBe( layout?.labelColor );
		}
	} );

	test( 'keeps top-level counts at regular weight on the current page', async ( {
		page,
	} ) => {
		await gotoStoryId(
			page,
			'design-system-components-navigationmenu--with-counts'
		);

		const link = page.getByRole( 'link', {
			name: 'Comments',
			description: '3 comments awaiting moderation',
		} );
		await expect( link ).toHaveAttribute( 'aria-current', 'page' );

		const label = link.locator( '[data-wp-ui-navigation-item-label]' );
		const suffix = link.locator( '[data-wp-ui-item-layout-suffix]' );
		await expect( label ).toHaveCSS( 'font-weight', '600' );
		await expect( suffix ).toHaveCSS( 'font-weight', '400' );
		await expect( suffix ).toHaveCSS(
			'font-variant-numeric',
			'tabular-nums'
		);

		const colors = await link.evaluate( ( element ) => ( {
			label: getComputedStyle(
				element.querySelector( '[data-wp-ui-navigation-item-label]' )!
			).color,
			suffix: getComputedStyle(
				element.querySelector( '[data-wp-ui-item-layout-suffix]' )!
			).color,
		} ) );
		expect( colors.suffix ).not.toBe( colors.label );
	} );

	test( 'positions flyouts by their full size', async ( { page } ) => {
		await gotoStoryId(
			page,
			'design-system-components-navigationmenu--custom-positioning'
		);

		// Leave room above the trigger, so the flyout opens on its requested
		// side. That is where the popup is positioned absolutely, and a
		// positioner without the popup's size collapses to 0x0.
		await page
			.getByRole( 'navigation', { name: 'Editor' } )
			.evaluate( ( nav ) => ( nav.style.marginBlockStart = '240px' ) );

		const trigger = page.getByRole( 'button', { name: 'Appearance' } );
		await trigger.click();

		const arrow = page.locator( '[aria-hidden="true"][data-side="top"]' );
		await expect( arrow ).toBeVisible();

		// Base UI positions the positioner, so it must take the popup's size.
		// A 0x0 positioner misplaces centered flyouts and their arrows.
		const boxes = await arrow.evaluate( ( element ) => {
			const popup = element.parentElement!;
			const positioner = popup.parentElement!.parentElement!;
			const popupRect = popup.getBoundingClientRect();
			const positionerRect = positioner.getBoundingClientRect();

			return {
				popup: [ popupRect.width, popupRect.height ],
				positioner: [ positionerRect.width, positionerRect.height ],
			};
		} );
		expect( boxes.positioner ).toEqual( boxes.popup );

		const triggerBox = await trigger.boundingBox();
		const arrowBox = await arrow.locator( 'svg' ).boundingBox();
		expect(
			arrowBox!.x +
				arrowBox!.width / 2 -
				triggerBox!.x -
				triggerBox!.width / 2
		).toBeCloseTo( 0, 0 );
	} );

	test( 'opens vertical flyouts to the side and keeps suffixes at the row end', async ( {
		page,
	} ) => {
		await gotoStoryId(
			page,
			'design-system-components-navigationmenu--vertical'
		);

		const pages = page.getByRole( 'link', { name: 'Pages' } );
		const templates = page.getByRole( 'button', { name: 'Templates' } );

		// The current section is marked while its flyout is closed.
		await expect( templates ).toHaveAttribute( 'aria-expanded', 'false' );
		await expect(
			templates.locator( '[data-wp-ui-navigation-item-label]' )
		).toHaveCSS( 'font-weight', '600' );

		const layout = await Promise.all(
			[ pages, templates ].map( ( item ) =>
				item.evaluate( ( element ) => {
					const itemRect = element.getBoundingClientRect();
					const label = element
						.querySelector( '[data-wp-ui-navigation-item-label]' )!
						.getBoundingClientRect();
					const suffix = element
						.querySelector( '[data-wp-ui-item-layout-suffix]' )!
						.getBoundingClientRect();
					const icons = element.querySelectorAll( 'svg' );
					const chevron =
						element.tagName === 'BUTTON'
							? icons[ icons.length - 1 ].getBoundingClientRect()
							: null;

					return {
						suffixAfterLabel: suffix.left > label.right,
						suffixEnd: itemRect.right - suffix.right,
						chevronAfterSuffix: chevron
							? chevron.left >= suffix.right
							: null,
						chevronEnd: chevron
							? itemRect.right - chevron.right
							: null,
					};
				} )
			)
		);

		// A parent's suffix sits just before its chevron at the row end.
		expect( layout[ 0 ].suffixAfterLabel ).toBe( true );
		expect( layout[ 1 ].chevronAfterSuffix ).toBe( true );
		expect( layout[ 1 ].chevronEnd ).toBeCloseTo( 4, 0 );
		// Items without a chevron hold its space, so the counts line up.
		expect( layout[ 0 ].suffixEnd ).toBeCloseTo( layout[ 1 ].suffixEnd, 0 );

		await templates.click();
		const arrow = page.locator( '[aria-hidden="true"][data-side]' ).last();
		await expect( arrow ).toHaveAttribute( 'data-side', 'inline-end' );

		const triggerBox = await templates.boundingBox();
		const popupBox = await arrow.locator( 'xpath=..' ).boundingBox();
		expect( popupBox!.x ).toBeGreaterThan(
			triggerBox!.x + triggerBox!.width
		);
		await expect(
			page.getByRole( 'link', { name: 'Archive' } )
		).toHaveAttribute( 'aria-current', 'page' );

		// The flyout moves up by its border and padding, so its first item
		// lines up with the trigger.
		const firstItemBox = await page
			.getByRole( 'link', { name: 'Single' } )
			.boundingBox();
		expect( firstItemBox!.y ).toBeCloseTo( triggerBox!.y, 0 );
	} );

	test( 'keeps the flyout open while moving from its trigger to its popup', async ( {
		page,
	} ) => {
		await gotoStoryId(
			page,
			'design-system-components-navigationmenu--flyout-navigation'
		);

		const trigger = page.getByRole( 'button', { name: 'Appearance' } );
		await trigger.hover();

		const popupLink = page.getByRole( 'link', { name: /Themes/ } );
		await popupLink.hover();

		await expect( trigger ).toHaveAttribute( 'aria-expanded', 'true' );
	} );

	test( 'starts the controlled example closed and closes demo hash links', async ( {
		page,
	} ) => {
		await gotoStoryId(
			page,
			'design-system-components-navigationmenu--controlled-root'
		);

		const trigger = page.getByRole( 'button', { name: 'Appearance' } );
		await expect( trigger ).toHaveAttribute( 'aria-expanded', 'false' );

		await trigger.click();
		await page.getByRole( 'link', { name: /Themes/ } ).click();

		await expect( trigger ).toHaveAttribute( 'aria-expanded', 'false' );
	} );

	test( 'settles switched flyout content without a residual translation', async ( {
		page,
	} ) => {
		await gotoStoryId(
			page,
			'design-system-components-navigationmenu--switching-flyouts'
		);

		await page.getByRole( 'button', { name: 'Appearance' } ).click();
		await page.getByRole( 'button', { name: 'Help' } ).hover();
		await expect(
			page.getByRole( 'link', { name: 'Documentation' } )
		).toBeVisible();

		const content = page
			.getByRole( 'link', { name: 'Documentation' } )
			.locator( 'xpath=ancestor::*[@data-activation-direction][1]' );
		await expect( content ).toHaveCSS( 'translate', '0px' );

		const popupTransitionProperty = await content.evaluate( ( element ) => {
			const popup = element.parentElement?.parentElement;
			return popup ? getComputedStyle( popup ).transitionProperty : '';
		} );

		expect( popupTransitionProperty ).toContain( 'width' );
		expect( popupTransitionProperty ).toContain( 'height' );
	} );

	test( 'keeps long and tall flyout content within the viewport', async ( {
		page,
	} ) => {
		await page.setViewportSize( { width: 320, height: 320 } );
		await gotoStoryId(
			page,
			'design-system-components-navigationmenu--tall-flyout-content'
		);

		await page.getByRole( 'button', { name: 'Destinations' } ).click();

		const longLink = page.getByRole( 'link', {
			name: 'A deliberately long translated navigation destination',
		} );
		await longLink.scrollIntoViewIfNeeded();
		const box = await longLink.boundingBox();
		expect( box ).not.toBeNull();
		expect( box!.x ).toBeGreaterThanOrEqual( 0 );
		expect( box!.x + box!.width ).toBeLessThanOrEqual( 320 );

		const lastLink = page.getByRole( 'link', { name: 'Destination 20' } );
		await lastLink.scrollIntoViewIfNeeded();
		await expect( lastLink ).toBeInViewport();
	} );

	test( 'keeps nested flyout chevrons pointing inline when open', async ( {
		page,
	} ) => {
		await gotoStoryId(
			page,
			'design-system-components-navigationmenu--two-level-nested-flyout'
		);

		await page.getByRole( 'button', { name: 'Appearance' } ).click();
		const nestedTrigger = page.getByRole( 'button', { name: 'Design' } );
		const chevron = nestedTrigger.locator( 'svg' );

		await expect( chevron ).toHaveCSS( 'rotate', '0deg' );
		await nestedTrigger.click();
		await expect( nestedTrigger ).toHaveAttribute(
			'aria-expanded',
			'true'
		);
		await expect( chevron ).toHaveCSS( 'rotate', '0deg' );
	} );

	test( 'navigates nested flyouts with Tab, Enter, and Escape', async ( {
		page,
	} ) => {
		await gotoStoryId(
			page,
			'design-system-components-navigationmenu--two-level-nested-flyout'
		);

		const outerTrigger = page.getByRole( 'button', {
			name: 'Appearance',
		} );
		await outerTrigger.focus();
		await page.keyboard.press( 'Enter' );
		await page.keyboard.press( 'Tab' );

		await expect( outerTrigger ).toHaveAttribute( 'aria-expanded', 'true' );
		await expect(
			page.getByRole( 'link', { name: 'Themes', exact: true } )
		).toBeFocused();

		await page.keyboard.press( 'Tab' );
		const nestedTrigger = page.getByRole( 'button', { name: 'Design' } );
		await expect( nestedTrigger ).toBeFocused();
		await page.keyboard.press( 'Enter' );
		await page.keyboard.press( 'Tab' );

		await expect( nestedTrigger ).toHaveAttribute(
			'aria-expanded',
			'true'
		);
		await expect(
			page.getByRole( 'link', { name: 'Themes', exact: true } ).filter( {
				has: page.locator( '[data-wp-ui-item-layout-prefix]' ),
			} )
		).toBeFocused();
		await page.keyboard.press( 'Escape' );
		await expect( nestedTrigger ).toBeFocused();
	} );

	test( 'preserves RTL direction in portaled flyouts', async ( { page } ) => {
		await gotoStoryId(
			page,
			'design-system-components-navigationmenu--two-level-nested-flyout',
			{ decorators: { direction: 'rtl' } }
		);

		await page.getByRole( 'button', { name: 'Appearance' } ).click();
		const nestedTrigger = page.getByRole( 'button', { name: 'Design' } );
		const chevron = nestedTrigger.locator( 'svg' );

		await expect( nestedTrigger ).toHaveCSS( 'direction', 'rtl' );
		await expect( chevron ).toHaveCSS( 'rotate', '180deg' );

		await nestedTrigger.focus();
		await page.keyboard.press( 'Enter' );
		await page.keyboard.press( 'Tab' );
		// The nested Themes link is the one with an icon.
		const richLink = page
			.getByRole( 'link', { name: 'Themes', exact: true } )
			.filter( {
				has: page.locator( '[data-wp-ui-item-layout-prefix]' ),
			} );
		await expect( richLink ).toBeFocused();
		await expect( richLink ).toHaveCSS( 'direction', 'rtl' );
		await expect(
			page.locator( '[data-side="inline-end"][aria-hidden="true"]' )
		).toHaveCSS( 'rotate', '90deg' );

		const prefixBox = await richLink
			.locator( '[data-wp-ui-item-layout-prefix]' )
			.boundingBox();
		const labelBox = await richLink
			.getByText( 'Themes', { exact: true } )
			.boundingBox();
		const suffixBox = await richLink
			.getByText( '12', { exact: true } )
			.boundingBox();

		expect( prefixBox ).not.toBeNull();
		expect( labelBox ).not.toBeNull();
		expect( suffixBox ).not.toBeNull();
		expect( prefixBox?.x ).toBeGreaterThan( labelBox?.x ?? 0 );
		expect( suffixBox?.x ).toBeLessThan( labelBox?.x ?? 0 );
	} );
} );
