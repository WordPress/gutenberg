import clsx from 'clsx';
import {
	createContext,
	useContext,
	useState,
	useRef,
	useLayoutEffect,
} from '@wordpress/element';
import { focus } from '@wordpress/dom';
import type { RefObject } from 'react';
import type {
	NavigationDirection,
	NavigationState,
	SidebarContentProps,
	SidebarContentWrapperProps,
	SidebarNavigation,
	SidebarNavigationProviderProps,
} from './types';

const DEFAULT_NAVIGATION_STATE: NavigationState = {
	direction: null,
	focusSelector: null,
};

export const SidebarNavigationContext = createContext< SidebarNavigation >( {
	get: () => DEFAULT_NAVIGATION_STATE,
	navigate: () => {},
} );
SidebarNavigationContext.displayName = 'SidebarNavigationContext';

// Focus a sidebar element after a navigation. The element to focus is either
// specified by `focusSelector` (when navigating back) or it is the screen's
// title, so screen readers announce the new screen. Screens without a title
// fall back to their first tabbable element.
const SCREEN_TITLE_SELECTOR = '.edit-site-sidebar-navigation-screen__title';

function focusSidebarElement(
	el: HTMLElement,
	direction: NavigationDirection,
	focusSelector: string | null
) {
	let elementToFocus;
	if ( direction === 'back' && focusSelector ) {
		elementToFocus = el.querySelector< HTMLElement >( focusSelector );
	}
	if ( direction !== null && ! elementToFocus ) {
		elementToFocus =
			el.querySelector< HTMLElement >( SCREEN_TITLE_SELECTOR ) ??
			focus.tabbable.find( el )[ 0 ] ??
			el;
	}
	elementToFocus?.focus();
}

// Navigation state that is updated when navigating back or forward. Helps us
// manage the animations and also focus.
function createNavState() {
	let state: NavigationState = {
		direction: null,
		focusSelector: null,
	};

	return {
		get() {
			return state;
		},
		navigate(
			direction: NavigationDirection,
			focusSelector: string | null = null
		) {
			state = {
				direction,
				focusSelector:
					direction === 'forward' && focusSelector
						? focusSelector
						: state.focusSelector,
			};
		},
	};
}

function SidebarContentWrapper( {
	children,
	shouldAnimate,
}: SidebarContentWrapperProps ) {
	const navState = useContext( SidebarNavigationContext );
	const wrapperRef = useRef< HTMLDivElement >( undefined );
	const [ navAnimation, setNavAnimation ] =
		useState< NavigationDirection >( null );

	useLayoutEffect( () => {
		const { direction, focusSelector } = navState.get();
		focusSidebarElement( wrapperRef.current!, direction, focusSelector );
		setNavAnimation( direction );
	}, [ navState ] );

	const wrapperCls = clsx(
		'edit-site-sidebar__screen-wrapper',
		/*
		 * Some panes do not have sub-panes and therefore
		 * should not animate when clicked on.
		 */
		shouldAnimate
			? {
					'slide-from-left': navAnimation === 'back',
					'slide-from-right': navAnimation === 'forward',
				}
			: {}
	);

	return (
		<div
			ref={ wrapperRef as RefObject< HTMLDivElement > }
			className={ wrapperCls }
		>
			{ children }
		</div>
	);
}

export function SidebarNavigationProvider( {
	children,
}: SidebarNavigationProviderProps ) {
	const [ navState ] = useState( createNavState );

	return (
		<SidebarNavigationContext.Provider value={ navState }>
			{ children }
		</SidebarNavigationContext.Provider>
	);
}

export function SidebarContent( {
	routeKey,
	shouldAnimate,
	children,
}: SidebarContentProps ) {
	return (
		<div className="edit-site-sidebar__content">
			<SidebarContentWrapper
				shouldAnimate={ shouldAnimate }
				key={ routeKey }
			>
				{ children }
			</SidebarContentWrapper>
		</div>
	);
}
