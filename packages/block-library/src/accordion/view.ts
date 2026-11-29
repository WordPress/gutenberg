import { store, getContext, getElement } from '@wordpress/interactivity';
import type { AccordionContext } from './types';

// Whether the hash has been handled for the current page load.
// This is used to prevent the hash from being handled multiple times.
let hashHandled = false;

const { actions } = store(
	'core/accordion',
	{
		state: {
			get isOpen() {
				const { id, accordionItems } = getContext< AccordionContext >();
				const accordionItem = accordionItems.find(
					( item ) => item.id === id
				);
				return accordionItem ? accordionItem.isOpen : false;
			},
			get isHidden() {
				const { id, accordionItems } = getContext< AccordionContext >();
				const accordionItem = accordionItems.find(
					( item ) => item.id === id
				);
				return accordionItem?.isOpen ? null : 'until-found';
			},
		},
		actions: {
			toggle: () => {
				const context = getContext< AccordionContext >();
				const { id, autoclose, accordionItems } = context;
				const accordionItem = accordionItems.find(
					( item ) => item.id === id
				);

				if ( ! accordionItem ) {
					return;
				}

				if ( autoclose ) {
					accordionItems.forEach( ( item ) => {
						item.isOpen =
							item.id === id ? ! accordionItem.isOpen : false;
					} );
				} else {
					accordionItem.isOpen = ! accordionItem.isOpen;
				}
			},
			openPanelByHash: () => {
				if ( hashHandled ) {
					return;
				}

				const context = getContext< AccordionContext >();
				const { id, accordionItems, autoclose } = context;
				const targetElement = document.querySelector( ':target' );

				if ( ! targetElement ) {
					return;
				}

				// The Accordion Item contains both its heading and its panel, so a
				// link to either one opens the item.
				const { ref } = getElement();

				if ( ! ref?.contains( targetElement ) ) {
					return;
				}

				hashHandled = true;

				if ( autoclose ) {
					accordionItems.forEach( ( item ) => {
						item.isOpen = item.id === id;
					} );
				} else {
					const targetItem = accordionItems.find(
						( item ) => item.id === id
					);

					if ( targetItem ) {
						targetItem.isOpen = true;
					}
				}

				// Wait for the panel to be opened before scrolling to it.
				window.setTimeout( () => {
					targetElement.scrollIntoView();
				}, 0 );
			},
			handleBeforeMatch: () => {
				const context = getContext< AccordionContext >();
				const { id, autoclose, accordionItems } = context;
				const accordionItem = accordionItems.find(
					( item ) => item.id === id
				);

				if ( accordionItem ) {
					if ( autoclose ) {
						accordionItems.forEach( ( item ) => {
							item.isOpen = item.id === id;
						} );
					} else {
						accordionItem.isOpen = true;
					}
				}
			},
		},
		callbacks: {
			initAccordionItems: () => {
				const context = getContext< AccordionContext >();
				const { id, openByDefault, accordionItems } = context;
				accordionItems.push( {
					id,
					isOpen: openByDefault,
				} );
				actions.openPanelByHash();
			},
			hashChange: () => {
				hashHandled = false;
				actions.openPanelByHash();
			},
		},
	},
	{ lock: true }
);
