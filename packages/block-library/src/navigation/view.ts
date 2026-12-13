import {
	store,
	getContext,
	getElement,
	withSyncEvent,
} from '@wordpress/interactivity';
import type {
	NavigationViewContext,
	NavigationViewStore,
	NavigationViewTrigger,
} from './types';

const focusableSelectors = [
	'a[href]',
	'input:not([disabled]):not([type="hidden"]):not([aria-hidden])',
	'select:not([disabled]):not([aria-hidden])',
	'textarea:not([disabled]):not([aria-hidden])',
	'button:not([disabled]):not([aria-hidden])',
	'[contenteditable]',
	'[tabindex]:not([tabindex^="-"])',
];

/**
 * Gets all visible focusable elements within a container.
 * Filters out elements that are hidden.
 *
 * @param ref - The container element to search within
 * @return Array of visible focusable elements
 */
function getFocusableElements( ref: HTMLElement ): HTMLElement[] {
	const focusableElements = ref.querySelectorAll< HTMLElement >(
		focusableSelectors.join( ',' )
	);
	return Array.from( focusableElements ).filter( ( element ) => {
		// Use modern checkVisibility API if available (Chrome 105+, Firefox 106+, Safari 17.4+)
		if ( typeof element.checkVisibility === 'function' ) {
			return element.checkVisibility( {
				checkOpacity: false,
				checkVisibilityCSS: true,
			} );
		}
		// Fallback for older browsers
		return element.offsetParent !== null;
	} );
}

const SUBMENU_SELECTOR = '.wp-block-navigation__submenu-container';

// Keep submenus at least this far inside the edge of the viewport.
const GUTTER = 8;

type LogicalSide = 'start' | 'end';

/**
 * Returns how far a box runs past the edges of the viewport, less the gutter.
 *
 * @param el The element to measure.
 * @return The overflow on each side in pixels, 0 where it fits.
 */
function getOverflow( el: HTMLElement ) {
	// `clientWidth` rather than `innerWidth`, which counts the scrollbar.
	const viewportWidth = document.documentElement.clientWidth;
	const rect = el.getBoundingClientRect();
	const left = Math.max( 0, GUTTER - rect.left );
	const right = Math.max( 0, rect.right - ( viewportWidth - GUTTER ) );
	return { left, right, total: left + right };
}

/**
 * Keeps the submenus of a top-level item inside the viewport.
 *
 * While the menu fits, nothing changes: the justification of the navigation
 * block decides which way submenus open. When the first submenu would run off
 * the edge of the viewport, it lines up with the other edge of its parent
 * item, or is held inside the viewport when neither fits. Each nested submenu
 * still flies out beside its parent where it fits. The first one that doesn't
 * opens in place, inside the submenu above, and so does every level below it.
 *
 * @param item The top-level `has-child` item that owns the submenus.
 */
function updateSubmenuLayout( item: HTMLElement ) {
	const firstLevel = item.querySelector< HTMLElement >(
		`:scope > ${ SUBMENU_SELECTOR }`
	);
	if ( ! firstLevel ) {
		return;
	}
	const nested = Array.from(
		firstLevel.querySelectorAll< HTMLElement >( SUBMENU_SELECTOR )
	);
	const containers = [ firstLevel, ...nested ];

	// Start from the layout the stylesheet gives.
	delete item.dataset.submenuAlign;
	delete item.dataset.submenuFly;
	item.style.removeProperty( '--navigation-submenu-inset' );
	item.style.removeProperty( '--navigation-submenu-width' );
	nested.forEach( ( el ) => delete el.dataset.submenuPlacement );

	// Inside an open overlay, and with "always open" submenus, every level is
	// already laid out in flow.
	if (
		item.classList.contains( 'open-always' ) ||
		item.closest(
			'.wp-block-navigation__responsive-container.is-menu-open'
		)
	) {
		return;
	}

	const isRTL = window.getComputedStyle( item ).direction === 'rtl';
	const opposite = ( side: LogicalSide ): LogicalSide =>
		side === 'start' ? 'end' : 'start';

	// The `min-width` the stylesheet, or the theme, gives an open submenu.
	const openMinWidth = window.getComputedStyle( firstLevel ).minWidth;
	const minWidth =
		! openMinWidth || openMinWidth === '0px' ? '200px' : openMinWidth;

	// Closed submenus collapse to nothing, so give every level its open size
	// while measuring. This all happens in one synchronous block, so nothing
	// is painted in between.
	const previousStyles = containers.map( ( el ) =>
		el.getAttribute( 'style' )
	);
	const forceOpen = ( el: HTMLElement, isInline = false ) => {
		el.style.setProperty( 'visibility', 'hidden', 'important' );
		el.style.setProperty( 'width', 'auto', 'important' );
		el.style.setProperty( 'height', 'auto', 'important' );
		el.style.setProperty( 'overflow', 'visible', 'important' );
		el.style.setProperty(
			'min-width',
			isInline ? '0' : minWidth,
			'important'
		);
	};

	try {
		containers.forEach( ( el ) => forceOpen( el ) );

		// The first submenu.
		if ( getOverflow( firstLevel ).total > 0 ) {
			const fits = ( [ 'start', 'end' ] as const ).find( ( align ) => {
				item.dataset.submenuAlign = align;
				return getOverflow( firstLevel ).total === 0;
			} );

			if ( fits ) {
				item.dataset.submenuAlign = fits;
				// Nested submenus fly out away from the edge it lines up with.
				item.dataset.submenuFly = opposite( fits );
			} else {
				// Neither fits, so hold it inside the viewport.
				delete item.dataset.submenuAlign;
				const viewportWidth = document.documentElement.clientWidth;
				const rect = firstLevel.getBoundingClientRect();
				const itemRect = item.getBoundingClientRect();
				const width = Math.min(
					rect.width,
					viewportWidth - 2 * GUTTER
				);
				const left = Math.min(
					Math.max( rect.left, GUTTER ),
					viewportWidth - GUTTER - width
				);
				const inset = isRTL
					? itemRect.right - ( left + width )
					: left - itemRect.left;
				item.style.setProperty(
					'--navigation-submenu-inset',
					`${ inset }px`
				);
				item.style.setProperty(
					'--navigation-submenu-width',
					`${ width }px`
				);
				item.dataset.submenuAlign = 'held';

				// Nested submenus fly out towards the side with more room.
				const held = firstLevel.getBoundingClientRect();
				const roomLeft = held.left;
				const roomRight = viewportWidth - held.right;
				const moreRoomOnRight = roomRight >= roomLeft;
				item.dataset.submenuFly =
					moreRoomOnRight !== isRTL ? 'end' : 'start';
			}
		}

		// Nested submenus, parents before children.
		nested.forEach( ( el ) => {
			const parent =
				el.parentElement?.closest< HTMLElement >( SUBMENU_SELECTOR );
			if (
				parent?.dataset.submenuPlacement === 'inline' ||
				getOverflow( el ).total > 0
			) {
				el.dataset.submenuPlacement = 'inline';
				forceOpen( el, true );
			}
		} );
	} finally {
		// Restore the styles even if measuring threw, or the submenus would
		// stay hidden.
		containers.forEach( ( el, index ) => {
			const previous = previousStyles[ index ];
			if ( previous === null ) {
				el.removeAttribute( 'style' );
			} else {
				el.setAttribute( 'style', previous );
			}
		} );
	}
}

// Top-level items whose submenus are open, so they can be measured again when
// the viewport is resized.
const openSubmenuItems = new Set< HTMLElement >();
let resizeTimeout: ReturnType< typeof setTimeout > | undefined;
window.addEventListener( 'resize', () => {
	clearTimeout( resizeTimeout );
	resizeTimeout = setTimeout( () => {
		openSubmenuItems.forEach( ( item ) => {
			if ( item.isConnected ) {
				updateSubmenuLayout( item );
			} else {
				openSubmenuItems.delete( item );
			}
		} );
	}, 100 );
} );

// This is a fix for Safari in iOS/iPadOS. Without it, Safari doesn't focus out
// when the user taps in the body. It can be removed once we add an overlay to
// capture the clicks, instead of relying on the focusout event.
document.addEventListener( 'click', () => {} );

// Extra time on top of the overlay's animation duration, in case
// `animationend` never fires, e.g. when a theme overrides the animation.
const FADE_OUT_BUFFER_MS = 100;

function prefersReducedMotion() {
	return window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
}

/**
 * Returns the length of the overlay's animation in milliseconds, or 0 when the
 * overlay has no animation, e.g. when a theme sets `animation: none`. The
 * fade-out uses the same duration as the fade-in.
 *
 * @param modal The overlay element.
 * @return The animation duration in milliseconds.
 */
function getOverlayAnimationDuration( modal: Element ): number {
	const { animationName, animationDuration } =
		window.getComputedStyle( modal );
	if ( animationName === 'none' ) {
		return 0;
	}
	// Several animations are comma separated, e.g. `0.1s, 200ms`.
	return Math.max(
		...animationDuration.split( ',' ).map( ( duration ) => {
			const value = parseFloat( duration );
			return duration.trim().endsWith( 'ms' ) ? value : value * 1000;
		} )
	);
}

/**
 * Ends the overlay fade-out: stops displaying the overlay and releases the
 * page scroll lock.
 *
 * @param ctx The navigation overlay context.
 */
function finishClosingOverlay( ctx: NavigationViewContext ) {
	clearTimeout( ctx.closingTimeout! );
	ctx.closingTimeout = null;
	ctx.isClosing = false;
	document.documentElement.classList.remove( 'has-modal-open' );
}

const { state, actions }: NavigationViewStore = store< NavigationViewStore >(
	'core/navigation',
	{
		state: {
			get roleAttribute(): 'dialog' | null {
				const ctx = getContext< NavigationViewContext >();
				return ctx.type === 'overlay' && state.isMenuOpen
					? 'dialog'
					: null;
			},
			get ariaModal(): 'true' | null {
				const ctx = getContext< NavigationViewContext >();
				return ctx.type === 'overlay' && state.isMenuOpen
					? 'true'
					: null;
			},
			get ariaLabel(): string | null | undefined {
				const ctx = getContext< NavigationViewContext >();
				return ctx.type === 'overlay' && state.isMenuOpen
					? ctx.ariaLabel
					: null;
			},
			get isMenuOpen(): boolean {
				// The menu is opened if either `click`, `hover` or `focus` is true.
				return (
					Object.values( state.menuOpenedBy ).filter( Boolean )
						.length > 0
				);
			},
			get isMenuClosing(): boolean {
				return !! getContext< NavigationViewContext >().isClosing;
			},
			get isMenuVisible(): boolean {
				// The overlay stays visible while it fades out.
				return state.isMenuOpen || state.isMenuClosing;
			},
			get menuOpenedBy(): Record< string, boolean > {
				const ctx = getContext< NavigationViewContext >();
				return ctx.type === 'overlay'
					? ctx.overlayOpenedBy
					: ctx.submenuOpenedBy;
			},
			get isSubmenuOpen(): boolean {
				const ctx = getContext< NavigationViewContext >();
				const isDefaultOverlayOpen =
					! ctx.hasCustomOverlay &&
					Object.values( ctx.overlayOpenedBy || {} ).filter( Boolean )
						.length > 0;

				// A submenu can be opened by user interaction or by being in a default overlay.
				// If it is a regular navigation or within a custom overlay, it is opened by user interaction.
				// If it's in a default overlay, it is forced opened via CSS.
				// Because default overlays always force submenus open, we return true
				// if the default overlay is open.
				return isDefaultOverlayOpen || state.isMenuOpen;
			},
		},
		actions: {
			openMenuOnHover( event?: PointerEvent ) {
				// Pointer events from touch should not open the submenu on hover;
				// touch devices toggle via the click action instead.
				if ( event?.pointerType === 'touch' ) {
					return;
				}
				const { type } = getContext< NavigationViewContext >();
				if ( type === 'submenu' ) {
					actions.openMenu( 'hover' );
				}
			},
			closeMenuOnHover( event?: PointerEvent ) {
				if ( event?.pointerType === 'touch' ) {
					return;
				}
				const { type } = getContext< NavigationViewContext >();
				if ( type === 'submenu' ) {
					actions.closeMenu( 'hover' );
				}
			},
			openMenuOnClick() {
				const ctx = getContext< NavigationViewContext >();
				const { ref } = getElement();
				ctx.previousFocus = ref;
				actions.openMenu( 'click' );
			},
			closeMenuOnClick() {
				actions.closeMenu( 'click' );
				actions.closeMenu( 'focus' );
			},
			openMenuOnFocus() {
				actions.openMenu( 'focus' );
			},
			toggleMenuOnClick() {
				const ctx = getContext< NavigationViewContext >();
				const { ref } = getElement();
				// Safari won't send focus to the clicked element, so we need to manually place it: https://bugs.webkit.org/show_bug.cgi?id=22261
				if ( window.document.activeElement !== ref ) {
					ref!.focus();
				}
				const { menuOpenedBy } = state;
				if ( menuOpenedBy.click || menuOpenedBy.focus ) {
					actions.closeMenu( 'click' );
					actions.closeMenu( 'focus' );
					// Also clear hover in case it was set by a synthetic pointerenter
					// on touch (e.g. the browser-fired mouseenter-equivalent before
					// the click event), ensuring the submenu fully closes.
					actions.closeMenu( 'hover' );
				} else {
					ctx.previousFocus = ref;
					actions.openMenu( 'click' );
				}
			},
			handleMenuKeydown: withSyncEvent( ( event: KeyboardEvent ) => {
				const { type, firstFocusableElement, lastFocusableElement } =
					getContext< NavigationViewContext >();
				if ( state.menuOpenedBy.click ) {
					// If Escape close the menu.
					if ( event.key === 'Escape' ) {
						// Ignore an Escape during IME composition, meant to cancel
						// unconfirmed CJK text. On Safari, the final key of a
						// composition can have `isComposing: false`, so also check
						// `keyCode === 229`.
						if ( event.isComposing || event.keyCode === 229 ) {
							return;
						}
						event.stopPropagation(); // Keeps ancestor menus open.
						actions.closeMenu( 'click' );
						actions.closeMenu( 'focus' );
						return;
					}

					// Trap focus if it is an overlay (main menu).
					if ( type === 'overlay' && event.key === 'Tab' ) {
						// If shift + tab it change the direction.
						if (
							event.shiftKey &&
							window.document.activeElement ===
								firstFocusableElement
						) {
							event.preventDefault();
							lastFocusableElement!.focus();
						} else if (
							! event.shiftKey &&
							window.document.activeElement ===
								lastFocusableElement
						) {
							event.preventDefault();
							firstFocusableElement!.focus();
						}
					}
				}
			} ),
			handleMenuFocusout: withSyncEvent( ( event: FocusEvent ) => {
				const { modal, type } = getContext< NavigationViewContext >();
				// If focus is outside modal, and in the document, close menu
				// event.target === The element losing focus
				// event.relatedTarget === The element receiving focus (if any)
				// When focusout is outside the document,
				// `window.document.activeElement` doesn't change.

				// The event.relatedTarget is null when something outside the navigation menu is clicked. This is only necessary for Safari.
				if (
					event.relatedTarget === null ||
					( ! modal?.contains( event.relatedTarget as Node | null ) &&
						event.target !== window.document.activeElement &&
						type === 'submenu' )
				) {
					actions.closeMenu( 'click' );
					actions.closeMenu( 'focus' );
				}
			} ),

			openMenu( menuOpenedOn: NavigationViewTrigger = 'click' ) {
				const ctx = getContext< NavigationViewContext >();
				const { type } = ctx;
				state.menuOpenedBy[ menuOpenedOn ] = true;
				// Reopening while the overlay is still fading out cancels the fade.
				if ( ctx.isClosing ) {
					finishClosingOverlay( ctx );
				}
				if ( type === 'overlay' ) {
					// Add a `has-modal-open` class to the <html> root.
					document.documentElement.classList.add( 'has-modal-open' );
				}
			},

			closeMenu( menuClosedOn: NavigationViewTrigger = 'click' ) {
				const ctx = getContext< NavigationViewContext >();
				state.menuOpenedBy[ menuClosedOn ] = false;
				// Check if the menu is still open or not.
				if ( ! state.isMenuOpen ) {
					if (
						ctx.modal?.contains( window.document.activeElement )
					) {
						ctx.previousFocus?.focus();
					}
					const modal = ctx.modal;
					ctx.modal = null;
					ctx.previousFocus = null;
					if ( ctx.type === 'overlay' ) {
						// Already fading out, e.g. closing for both `click` and `focus`.
						if ( ctx.isClosing ) {
							return;
						}
						const animationDuration =
							modal && ! prefersReducedMotion()
								? getOverlayAnimationDuration( modal )
								: 0;
						if ( animationDuration ) {
							// Keep the overlay displayed until its fade-out ends.
							ctx.isClosing = true;
							// Safety net in case `animationend` never fires.
							ctx.closingTimeout = setTimeout(
								() => finishClosingOverlay( ctx ),
								animationDuration + FADE_OUT_BUFFER_MS
							);
						} else {
							document.documentElement.classList.remove(
								'has-modal-open'
							);
						}
					}
				}
			},

			handleOverlayAnimationEnd( event: AnimationEvent ) {
				const ctx = getContext< NavigationViewContext >();
				if (
					ctx.isClosing &&
					event.target === event.currentTarget &&
					event.animationName === 'overlay-menu__fade-out-animation'
				) {
					finishClosingOverlay( ctx );
				}
			},
		},
		callbacks: {
			initMenu() {
				const ctx = getContext< NavigationViewContext >();
				const { ref } = getElement();
				if ( state.isMenuOpen ) {
					const focusableElements = getFocusableElements( ref! );
					ctx.modal = ref;
					ctx.firstFocusableElement = focusableElements[ 0 ];
					ctx.lastFocusableElement =
						focusableElements[ focusableElements.length - 1 ];
				}
			},
			focusFirstElement() {
				const { ref } = getElement();
				if ( state.isMenuOpen ) {
					const focusableElements = getFocusableElements( ref! );
					focusableElements?.[ 0 ]?.focus();
				}
			},
			updateSubmenuLayout() {
				const { type } = getContext< NavigationViewContext >();
				const { ref } = getElement();
				if ( type !== 'submenu' || ! ref ) {
					return;
				}

				// Only top-level items are measured: the measurement spans
				// every level nested below them.
				if ( ref.parentElement?.closest( SUBMENU_SELECTOR ) ) {
					return;
				}

				if ( ! state.isMenuOpen ) {
					openSubmenuItems.delete( ref );
					return;
				}

				openSubmenuItems.add( ref );
				updateSubmenuLayout( ref );
			},
		},
	},
	{ lock: true }
);
