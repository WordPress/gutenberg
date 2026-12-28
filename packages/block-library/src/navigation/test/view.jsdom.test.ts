import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NavigationViewContext, NavigationViewStore } from '../types';

let mockRegisteredStore: NavigationViewStore | null;
let mockCurrentContext: Partial< NavigationViewContext > | null;
let mockCurrentRef: HTMLElement | null;

vi.mock( import( '@wordpress/interactivity' ), ( () => ( {
	store: ( _name: string, config: NavigationViewStore ) => {
		mockRegisteredStore = config;
		return config;
	},
	getContext: () => mockCurrentContext,
	getElement: () => ( {
		ref: mockCurrentRef ?? document.createElement( 'li' ),
	} ),
	withSyncEvent: ( fn: unknown ) => fn,
} ) ) as never );

describe( 'Navigation view script', () => {
	beforeEach( async () => {
		vi.resetModules();
		mockRegisteredStore = null;
		mockCurrentContext = null;
		mockCurrentRef = null;
		// Import the view.ts script to register the store
		await import( '../view' );
	} );

	it( 'updates submenuOpenedBy.hover when hovering a submenu inside an open overlay', () => {
		// Mock the context for a submenu inside an open overlay
		mockCurrentContext = {
			type: 'submenu',
			submenuOpenedBy: { click: false, hover: false, focus: false },
			overlayOpenedBy: { click: true, hover: false, focus: false },
		};

		const { state, actions } = mockRegisteredStore!;

		// Verify initial state
		expect( state.isSubmenuOpen ).toBe( true ); // because overlay is open
		expect( mockCurrentContext.submenuOpenedBy!.hover ).toBe( false );

		// Simulate hover enter
		actions.openMenuOnHover( {
			pointerType: 'mouse',
		} as PointerEvent );

		// Verify that hover state is tracked even though submenu is already "open" visually
		expect( mockCurrentContext.submenuOpenedBy!.hover ).toBe( true );
		expect( state.isSubmenuOpen ).toBe( true ); // remains true

		// Simulate hover leave
		actions.closeMenuOnHover( {
			pointerType: 'mouse',
		} as PointerEvent );

		// Verify hover state is cleared
		expect( mockCurrentContext.submenuOpenedBy!.hover ).toBe( false );
		expect( state.isSubmenuOpen ).toBe( true ); // remains true because overlay is still open
	} );

	it( 'keeps a submenu inside an open custom overlay closed until it is opened', () => {
		// A custom overlay is excluded from the styles that display every
		// submenu, so opening the overlay must not report the submenu as open.
		mockCurrentContext = {
			type: 'submenu',
			submenuOpenedBy: { click: false, hover: false, focus: false },
			overlayOpenedBy: { click: true, hover: false, focus: false },
			hasCustomOverlay: true,
		};

		const { state, actions } = mockRegisteredStore!;

		expect( state.isSubmenuOpen ).toBe( false );

		// Opening the submenu itself is what expands it.
		actions.openMenu( 'click' );
		expect( state.isSubmenuOpen ).toBe( true );

		// And it can be closed again while the overlay stays open.
		actions.closeMenu( 'click' );
		expect( state.isSubmenuOpen ).toBe( false );
	} );

	describe( 'Escape on a submenu opened by hover', () => {
		const escape = ( init: KeyboardEventInit = {} ) =>
			new KeyboardEvent( 'keydown', { key: 'Escape', ...init } );

		const hoverSubmenu = () => {
			mockCurrentContext = {
				type: 'submenu',
				submenuOpenedBy: { click: false, hover: false, focus: false },
				isDismissed: false,
			};
			mockRegisteredStore!.actions.openMenuOnHover( {
				pointerType: 'mouse',
			} as PointerEvent );
		};

		it( 'closes the submenu and keeps it dismissed until the pointer leaves', () => {
			hoverSubmenu();
			const { state, actions } = mockRegisteredStore!;
			expect( state.isSubmenuOpen ).toBe( true );

			// Escape reaches the document, as focus is not in the submenu.
			actions.closeHoverMenuOnEscape( escape() );
			expect( state.isSubmenuOpen ).toBe( false );
			expect( mockCurrentContext!.isDismissed ).toBe( true );

			// Moving the pointer away ends the dismissal.
			actions.closeMenuOnHover( {
				pointerType: 'mouse',
			} as PointerEvent );
			expect( mockCurrentContext!.isDismissed ).toBe( false );

			// Hovering again opens the submenu.
			actions.openMenuOnHover( { pointerType: 'mouse' } as PointerEvent );
			expect( state.isSubmenuOpen ).toBe( true );
		} );

		it( 'ignores Escape during IME composition and other keys', () => {
			hoverSubmenu();
			const { state, actions } = mockRegisteredStore!;

			actions.closeHoverMenuOnEscape( escape( { isComposing: true } ) );
			actions.closeHoverMenuOnEscape(
				new KeyboardEvent( 'keydown', { key: 'Enter' } )
			);
			expect( state.isSubmenuOpen ).toBe( true );
			expect( mockCurrentContext!.isDismissed ).toBe( false );
		} );

		it( 'leaves submenus that were not opened by hover alone', () => {
			mockCurrentContext = {
				type: 'submenu',
				submenuOpenedBy: { click: true, hover: false, focus: false },
				isDismissed: false,
			};
			const { state, actions } = mockRegisteredStore!;

			actions.closeHoverMenuOnEscape( escape() );
			expect( state.isSubmenuOpen ).toBe( true );
			expect( mockCurrentContext.isDismissed ).toBe( false );
		} );

		it( 'closes a submenu opened by click while the pointer rests on it', () => {
			hoverSubmenu();
			const { state, actions } = mockRegisteredStore!;
			actions.openMenu( 'click' );

			const event = escape();
			const stopPropagation = vi.spyOn( event, 'stopPropagation' );
			actions.handleMenuKeydown( event );

			expect( stopPropagation ).toHaveBeenCalled();
			expect( state.isSubmenuOpen ).toBe( false );
			expect( mockCurrentContext!.isDismissed ).toBe( true );
		} );

		it( 'hides a submenu reopened by click after a dismissal when Escape closes it', () => {
			hoverSubmenu();
			const { state, actions } = mockRegisteredStore!;
			actions.closeHoverMenuOnEscape( escape() );

			// Clicking the toggle without moving the pointer reopens it, and
			// the dismissal stays in place for the `:hover` styles.
			actions.openMenu( 'click' );
			expect( state.isSubmenuOpen ).toBe( true );
			expect( mockCurrentContext!.isDismissed ).toBe( true );

			actions.handleMenuKeydown( escape() );
			expect( state.isSubmenuOpen ).toBe( false );
			expect( mockCurrentContext!.isDismissed ).toBe( true );
		} );

		it( 'leaves Escape to an open default overlay', () => {
			hoverSubmenu();
			mockCurrentContext!.overlayOpenedBy = {
				click: true,
				hover: false,
				focus: false,
			};
			const { actions } = mockRegisteredStore!;

			const event = escape();
			const stopPropagation = vi.spyOn( event, 'stopPropagation' );
			actions.handleMenuKeydown( event );
			actions.closeHoverMenuOnEscape( escape() );

			// The event bubbles up to the overlay, which closes itself.
			expect( stopPropagation ).not.toHaveBeenCalled();
			expect( mockCurrentContext!.submenuOpenedBy!.hover ).toBe( true );
			expect( mockCurrentContext!.isDismissed ).toBe( false );
		} );

		it( 'still dismisses a hovered submenu inside an open custom overlay', () => {
			hoverSubmenu();
			mockCurrentContext!.overlayOpenedBy = {
				click: true,
				hover: false,
				focus: false,
			};
			mockCurrentContext!.hasCustomOverlay = true;
			const { actions } = mockRegisteredStore!;

			actions.closeHoverMenuOnEscape( escape() );
			expect( mockCurrentContext!.submenuOpenedBy!.hover ).toBe( false );
			expect( mockCurrentContext!.isDismissed ).toBe( true );
		} );

		it( 'focuses the submenu item when the parent link has no URL', () => {
			document.body.innerHTML = `
				<li id="parent-item" class="has-child" tabindex="-1">
					<a class="wp-block-navigation-item__content">Parent</a>
					<ul class="wp-block-navigation__submenu-container">
						<li><a id="child" class="wp-block-navigation-item__content" href="#child">Child</a></li>
					</ul>
				</li>
			`;
			mockCurrentRef = document.getElementById( 'parent-item' );
			hoverSubmenu();
			const { state, actions } = mockRegisteredStore!;
			document.getElementById( 'child' )!.focus();

			actions.handleMenuKeydown( escape() );

			expect( state.isSubmenuOpen ).toBe( false );
			expect( document.getElementById( 'parent-item' ) ).toHaveFocus();
		} );

		it( 'moves focus out of the submenu before hiding it', () => {
			document.body.innerHTML = `
				<li id="parent-item" class="has-child">
					<a class="wp-block-navigation-item__content" href="#parent">Parent</a>
					<button id="toggle" class="wp-block-navigation-submenu__toggle">Toggle</button>
					<ul class="wp-block-navigation__submenu-container">
						<li><a id="child" class="wp-block-navigation-item__content" href="#child">Child</a></li>
					</ul>
				</li>
			`;
			mockCurrentRef = document.getElementById( 'parent-item' );
			hoverSubmenu();
			const { state, actions } = mockRegisteredStore!;
			document.getElementById( 'child' )!.focus();

			const event = escape();
			const stopPropagation = vi.spyOn( event, 'stopPropagation' );
			actions.handleMenuKeydown( event );

			// Ancestor submenus stay open.
			expect( stopPropagation ).toHaveBeenCalled();
			expect( state.isSubmenuOpen ).toBe( false );
			expect( document.getElementById( 'toggle' ) ).toHaveFocus();
		} );

		it( 'keeps the dismissal while focus stays in the item after the pointer leaves', () => {
			document.body.innerHTML = `
				<li id="parent-item" class="has-child" tabindex="-1">
					<a class="wp-block-navigation-item__content">Parent</a>
					<ul class="wp-block-navigation__submenu-container">
						<li><a id="child" class="wp-block-navigation-item__content" href="#child">Child</a></li>
					</ul>
				</li>
				<a id="outside" href="#outside">Outside</a>
			`;
			const item = document.getElementById( 'parent-item' )!;
			mockCurrentRef = item;
			hoverSubmenu();
			const { actions } = mockRegisteredStore!;
			document.getElementById( 'child' )!.focus();
			actions.handleMenuKeydown( escape() );
			expect( item ).toHaveFocus();

			// `:focus-within` would show the submenu again, so it stays dismissed.
			actions.closeMenuOnHover( {
				pointerType: 'mouse',
			} as PointerEvent );
			expect( mockCurrentContext!.isDismissed ).toBe( true );

			// Moving focus out of the item ends the dismissal.
			const outside = document.getElementById( 'outside' )!;
			actions.handleMenuFocusout(
				new FocusEvent( 'focusout', { relatedTarget: outside } )
			);
			expect( mockCurrentContext!.isDismissed ).toBe( false );
		} );
	} );
} );
