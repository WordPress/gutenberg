import {
	store,
	getContext,
	getElement,
	withSyncEvent,
} from '@wordpress/interactivity';

interface SearchContext {
	isSearchInputVisible: boolean;
	ariaLabelCollapsed: string;
	ariaLabelExpanded: string;
	inputId: string;
}

const { actions } = store(
	'core/search',
	{
		state: {
			get ariaLabel() {
				const {
					isSearchInputVisible,
					ariaLabelCollapsed,
					ariaLabelExpanded,
				} = getContext< SearchContext >();
				return isSearchInputVisible
					? ariaLabelExpanded
					: ariaLabelCollapsed;
			},
			get ariaControls() {
				const { isSearchInputVisible, inputId } =
					getContext< SearchContext >();
				return isSearchInputVisible ? null : inputId;
			},
			get type() {
				const { isSearchInputVisible } = getContext< SearchContext >();
				return isSearchInputVisible ? 'submit' : 'button';
			},
			get tabindex() {
				const { isSearchInputVisible } = getContext< SearchContext >();
				return isSearchInputVisible ? '0' : '-1';
			},
		},
		actions: {
			openSearchInput: withSyncEvent( ( event: Event ) => {
				const ctx = getContext< SearchContext >();
				const { ref } = getElement();
				if ( ! ctx.isSearchInputVisible ) {
					event.preventDefault();
					ctx.isSearchInputVisible = true;
					(
						ref?.parentElement?.querySelector(
							'input'
						) as HTMLElement | null
					 )?.focus();
				}
			} ),
			closeSearchInput() {
				const ctx = getContext< SearchContext >();
				ctx.isSearchInputVisible = false;
			},
			handleSearchKeydown: withSyncEvent( ( event: KeyboardEvent ) => {
				// Ignore keydown events during IME composition, e.g. an Escape
				// meant to cancel unconfirmed CJK text. On Safari, the final key
				// of a composition can have `isComposing: false`, so also check
				// `keyCode === 229`.
				if ( event?.isComposing || event?.keyCode === 229 ) {
					return;
				}
				const { ref } = getElement();
				// If Escape close the menu.
				if ( event?.key === 'Escape' ) {
					actions.closeSearchInput();
					(
						ref?.querySelector( 'button' ) as HTMLElement | null
					 )?.focus();
				}
			} ),
			handleSearchFocusout: withSyncEvent( ( event: FocusEvent ) => {
				const { ref } = getElement();
				// If focus is outside search form, and in the document, close menu
				// event.target === The element losing focus
				// event.relatedTarget === The element receiving focus (if any)
				// When focusout is outside the document,
				// `window.document.activeElement` doesn't change.
				if (
					! ref?.contains( event.relatedTarget as Node | null ) &&
					event.target !== window.document.activeElement
				) {
					actions.closeSearchInput();
				}
			} ),
		},
	},
	{ lock: true }
);
