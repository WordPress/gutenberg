import {
	store,
	getConfig,
	getContext,
	getElement,
	withSyncEvent,
} from '@wordpress/interactivity';
import type { TabsStore, TabsStoreContext } from './types';

const { actions, state }: TabsStore = store< TabsStore >(
	'core/tabs',
	{
		state: {
			/**
			 * Gets a contextually aware list of tabs for the current tabs block.
			 */
			get tabsList(): string[] {
				const context = getContext< TabsStoreContext >();
				const tabsId = context?.tabsId;
				const tabsList = state[ tabsId ] as string[];
				return tabsList;
			},
			/**
			 * Gets the index of the active tab element whether it
			 * is a tab label or tab panel.
			 */
			get tabIndex(): number | null {
				const { attributes } = getElement();
				const tabId =
					( attributes?.id as string | undefined )?.replace(
						'tab__',
						''
					) || null;
				if ( ! tabId ) {
					return null;
				}
				const { tabsList } = state;
				const tabIndex = tabsList.findIndex(
					( t: string ) => t === tabId
				);
				return tabIndex;
			},
			/**
			 * Whether the tab panel or tab label is the active tab.
			 */
			get isActiveTab(): boolean {
				const { activeTabIndex } = getContext< TabsStoreContext >();
				const { tabIndex } = state;
				return activeTabIndex === tabIndex;
			},
			/**
			 * The value of the hidden attribute for tab panels.
			 *
			 * Inactive panels use the `until-found` state rather than being
			 * hidden outright, so their content stays reachable by the
			 * browser's find-in-page and by fragment navigation. The browser
			 * fires `beforematch` on the panel before revealing it, which is
			 * where the matching tab gets activated.
			 */
			get isHidden(): string | null {
				return state.isActiveTab ? null : 'until-found';
			},
			/**
			 * The value of the tabindex attribute for tab buttons and tab
			 * panels. Only the active tab should be in the tab sequence.
			 *
			 * An inactive panel is hidden with `until-found`, which leaves it
			 * in the layout, so it stays focusable unless it is taken out of
			 * the tab sequence here.
			 */
			get tabIndexAttribute(): number {
				return state.isActiveTab ? 0 : -1;
			},
		},
		actions: {
			/**
			 * Handles the keydown events for the tab buttons.
			 *
			 * @param event The keydown event.
			 */
			handleTabKeyDown: withSyncEvent( ( event: KeyboardEvent ) => {
				const { tabIndex, tabsList } = state;

				if ( tabIndex === null ) {
					return;
				}

				const { ref } = getElement();
				const isVertical =
					ref?.parentElement?.getAttribute( 'aria-orientation' ) ===
					'vertical';
				const nextKey = isVertical ? 'ArrowDown' : 'ArrowRight';
				const previousKey = isVertical ? 'ArrowUp' : 'ArrowLeft';
				// Swap the Left and Right arrows on RTL sites.
				const step =
					! isVertical && ( getConfig() as { isRTL?: boolean } ).isRTL
						? -1
						: 1;

				if ( event.key === nextKey ) {
					event.preventDefault();
					actions.moveFocus( tabIndex + step );
				} else if ( event.key === previousKey ) {
					event.preventDefault();
					actions.moveFocus( tabIndex - step );
				} else if ( event.key === 'Home' ) {
					event.preventDefault();
					actions.moveFocus( 0 );
				} else if ( event.key === 'End' ) {
					event.preventDefault();
					actions.moveFocus( tabsList.length - 1 );
				}
			} ),
			/**
			 * Handles the click event for the tab label.
			 *
			 * @param event The click event.
			 */
			handleTabClick: withSyncEvent( ( event: MouseEvent ) => {
				event.preventDefault();

				const { tabIndex } = state;
				if ( tabIndex !== null ) {
					actions.setActiveTab( tabIndex );
				}
			} ),
			/**
			 * Activates the tab whose panel the browser is about to reveal.
			 *
			 * Fired on a panel hidden with `until-found` when find-in-page or
			 * a fragment navigation matches content inside it.
			 */
			handleBeforeMatch: () => {
				const { tabIndex } = state;
				if ( tabIndex !== null ) {
					actions.setActiveTab( tabIndex );
				}
			},
			/**
			 * Moves focus to a specific tab without activating it.
			 *
			 * @param tabIndex The index to move focus to.
			 */
			moveFocus: ( tabIndex: number ) => {
				const { tabsList } = state;

				if ( ! tabsList || tabsList.length === 0 ) {
					return;
				}

				let newIndex = tabIndex;
				if ( newIndex < 0 ) {
					newIndex = tabsList.length - 1;
				} else if ( newIndex >= tabsList.length ) {
					newIndex = 0;
				}

				const tabId = tabsList[ newIndex ];
				const tabElement = document.getElementById( 'tab__' + tabId );
				if ( tabElement ) {
					tabElement.focus();
				}
			},
			/**
			 * Sets the active tab index.
			 *
			 * @param tabIndex    The index of the active tab.
			 * @param scrollToTab Whether to scroll to the tab element.
			 */
			setActiveTab: ( tabIndex: number, scrollToTab = false ) => {
				const { tabsList } = state;

				if ( ! tabsList || tabsList.length === 0 ) {
					return;
				}

				let newIndex = tabIndex;
				if ( newIndex < 0 ) {
					newIndex = 0;
				} else if ( newIndex >= tabsList.length ) {
					newIndex = tabsList.length - 1;
				}

				const context = getContext< TabsStoreContext >();
				context.activeTabIndex = newIndex;

				if ( scrollToTab ) {
					const tabId = tabsList[ newIndex ];
					const tabElement = document.getElementById( tabId );
					if ( tabElement ) {
						setTimeout( () => {
							tabElement.scrollIntoView( { behavior: 'smooth' } );
						}, 100 );
					}
				}
			},
		},
		callbacks: {
			observeTabListOrientation: () => {
				const { ref } = getElement();
				const tabs = ref?.parentElement;
				if (
					! ref ||
					! tabs?.matches( '.wp-block-tabs.is-tab-placement-beside' )
				) {
					return;
				}

				const updateOrientation = () => {
					// Use the displayed layout so the keys and screen readers
					// follow the same breakpoint as the CSS.
					const { flexDirection } = window.getComputedStyle( ref );
					ref.setAttribute(
						'aria-orientation',
						flexDirection === 'column' ? 'vertical' : 'horizontal'
					);
				};
				const observer = new window.ResizeObserver( updateOrientation );
				observer.observe( tabs );
				updateOrientation();

				return () => observer.disconnect();
			},
			activateTabByHash: () => {
				const { tabsList } = state;

				if ( ! tabsList || tabsList.length === 0 ) {
					return;
				}

				const targetElement = document.querySelector( ':target' );
				if ( ! targetElement ) {
					return;
				}

				const panelIndex = tabsList.findIndex(
					( t: string ) => t === targetElement.id
				);
				if ( panelIndex >= 0 ) {
					actions.setActiveTab( panelIndex, true );
					return;
				}

				// Walk up the panels containing the target rather than taking
				// the nearest one, so that nested tabs resolve to the panel
				// belonging to this block.
				let panel = targetElement.closest( '.wp-block-tab-panel' );
				let tabIndex = -1;

				while ( panel && tabIndex < 0 ) {
					tabIndex = tabsList.findIndex(
						( t: string ) => t === panel!.id
					);
					panel =
						panel.parentElement?.closest( '.wp-block-tab-panel' ) ??
						null;
				}

				if ( tabIndex < 0 ) {
					return;
				}

				actions.setActiveTab( tabIndex );
				window.setTimeout( () => {
					targetElement.scrollIntoView();
				}, 0 );
			},
		},
	},
	{
		lock: true,
	}
);
