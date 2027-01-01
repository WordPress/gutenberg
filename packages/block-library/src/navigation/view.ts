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
 * Whether a keydown event is an Escape press, ignoring an Escape during IME
 * composition, meant to cancel unconfirmed CJK text. On Safari, the final key
 * of a composition can have `isComposing: false`, so also check
 * `keyCode === 229`.
 *
 * @param event The keydown event.
 * @return Whether the event should close a menu.
 */
function isEscapeKey( event: KeyboardEvent ): boolean {
	return (
		event.key === 'Escape' && ! event.isComposing && event.keyCode !== 229
	);
}

/**
 * Whether a menu is inside a default overlay that is open. The default
 * overlay displays every submenu, so these submenus can't be dismissed on their
 * own.
 *
 * @param ctx The navigation context.
 * @return Whether a default overlay is open around the menu.
 */
function isInOpenDefaultOverlay( ctx: NavigationViewContext ): boolean {
	return (
		! ctx.hasCustomOverlay &&
		Object.values( ctx.overlayOpenedBy || {} ).some( Boolean )
	);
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
				const isDefaultOverlayOpen = isInOpenDefaultOverlay( ctx );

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
				const ctx = getContext< NavigationViewContext >();
				if ( ctx.type === 'submenu' ) {
					// Moving the pointer away ends a dismissal by Escape, unless
					// focus is still in the item, where `:focus-within` would
					// show the submenu again. Then it ends when focus leaves.
					const { ref } = getElement();
					if ( ! ref?.contains( window.document.activeElement ) ) {
						ctx.isDismissed = false;
					}
					actions.closeMenu( 'hover' );
				}
			},
			dismissHoverMenu() {
				const ctx = getContext< NavigationViewContext >();
				if ( ctx.type === 'submenu' && state.menuOpenedBy.hover ) {
					// The pointer still rests on the submenu, so hide it from the
					// `:hover` styles until the pointer leaves.
					ctx.isDismissed = true;
					actions.closeMenu( 'hover' );
				}
			},
			closeHoverMenuOnEscape( event: KeyboardEvent ) {
				// Hovering doesn't move focus into the submenu, so Escape is
				// listened for on the document. An open default overlay keeps
				// its submenus displayed, so Escape is left to the overlay.
				if (
					isEscapeKey( event ) &&
					! isInOpenDefaultOverlay(
						getContext< NavigationViewContext >()
					)
				) {
					actions.dismissHoverMenu();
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
				const ctx = getContext< NavigationViewContext >();
				const { type, firstFocusableElement, lastFocusableElement } =
					ctx;
				if ( state.menuOpenedBy.click ) {
					// If Escape close the menu.
					if ( event.key === 'Escape' ) {
						if ( ! isEscapeKey( event ) ) {
							return;
						}
						event.stopPropagation(); // Keeps ancestor menus open.
						// Close for `hover` first, so that the last close moves
						// focus back.
						actions.dismissHoverMenu();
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
				} else if (
					type === 'submenu' &&
					state.menuOpenedBy.hover &&
					isEscapeKey( event ) &&
					// An open default overlay displays its submenus, so let
					// Escape reach the overlay and close it instead.
					! isInOpenDefaultOverlay( ctx )
				) {
					event.stopPropagation(); // Keeps ancestor menus open.
					const { ref } = getElement();
					// Don't leave focus in the submenu that is about to be hidden.
					const submenu = ref?.querySelector(
						'.wp-block-navigation__submenu-container'
					);
					if ( submenu?.contains( window.document.activeElement ) ) {
						const toggle = ref!.querySelector< HTMLElement >(
							':scope > .wp-block-navigation-submenu__toggle'
						);
						const link = ref!.querySelector< HTMLElement >(
							':scope > .wp-block-navigation-item__content'
						);
						( toggle ?? link )?.focus();
						// A parent link without a URL can't take focus, so fall
						// back to the `<li>`, which has `tabindex="-1"`.
						if (
							submenu.contains( window.document.activeElement )
						) {
							ref!.focus();
						}
					}
					actions.dismissHoverMenu();
				}
			} ),
			handleMenuFocusout: withSyncEvent( ( event: FocusEvent ) => {
				const ctx = getContext< NavigationViewContext >();
				const { modal, type } = ctx;
				const { ref } = getElement();
				// A dismissal kept for focus ends once focus leaves the item,
				// unless the pointer still rests on it.
				if (
					ctx.isDismissed &&
					! ref?.contains( event.relatedTarget as Node | null ) &&
					! ref?.matches( ':hover' )
				) {
					ctx.isDismissed = false;
				}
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
				// Opening by click shows the submenu through `aria-expanded`, so
				// a dismissal by Escape can stay in place while the pointer rests
				// on it. Escape then hides the submenu again after closing it.
				if ( type === 'submenu' && menuOpenedOn !== 'click' ) {
					ctx.isDismissed = false;
				}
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
		},
	},
	{ lock: true }
);
