import {
	store,
	getContext,
	getElement,
	withSyncEvent,
	renderHTML,
	watch,
} from '@wordpress/interactivity';

const requestsByTarget = new WeakMap();
let navigationGeneration = 0;
const { state: routerState } = store( 'core/router' );
watch( () => {
	if ( routerState.navigating ) {
		navigationGeneration += 1;
	}
} );

/*
 * Counter buttons for the slot-based overlapping re-render tests, bound to
 * the island's context so both slots share one counter.
 */
const ITEM_A =
	'<button data-testid="item-a" data-wp-text="context.count" data-wp-on--click="actions.increment">0</button>';
const ITEM_B =
	'<button data-testid="item-b" data-wp-text="context.count" data-wp-on--click="actions.increment">0</button>';

const { state } = store( 'test/render-html', {
	state: {
		isHydrated: 'no',
		lifecycle: null,
		watchText: 'not watched',
		items: [ 'one', 'two', 'three' ],
		resizeCount: 0,
	},
	callbacks: {
		updateWatch() {
			state.watchText = `watched ${ state.items.length }`;
		},
	},
	actions: {
		increment() {
			const context = getContext();
			context.count += 1;
		},
		incResize() {
			state.resizeCount += 1;
		},
		addItem() {
			state.items = [
				...state.items,
				`item-${ state.items.length + 1 }`,
			];
		},
		initFragment() {
			state.lifecycle = 'initialized';
			state.isHydrated = 'yes';
		},
		/*
		 * Generic fragment loader. The button's `data-mode` attribute
		 * selects the `renderHTML` mode; `data-fragment-url` the endpoint.
		 */
		*loadFragment() {
			yield* loadFragment( '[data-testid="target"]' );
		},
		/*
		 * Loads a window-listener node into a SPECIFIC container (the router
		 * region's content), as a separate renderHTML fragment — the scenario
		 * where a navigation must clean up that node's listeners.
		 */
		*loadListenerIntoRegion() {
			yield* loadFragment( '[data-testid="region-content"]' );
		},
		/*
		 * Splices a counter button into a container INSIDE the nested island
		 * (loaded via `load-nested`). Lives in the OUTER store because the
		 * triggering button is part of the outer island's markup — but the
		 * spliced content resolves the NESTED island's namespace/store.
		 */
		renderIntoNested() {
			const content = document.querySelector(
				'[data-testid="nested-container"]'
			);
			if ( content ) {
				renderHTML(
					content,
					'<button data-testid="nested-btn" data-wp-on--click="actions.inc" data-wp-text="state.count">0</button>'
				);
			}
		},
		/*
		 * Overlapping re-renders: each item lives in its own container slot.
		 * Re-rendering one slot with fresh markup must never disturb the
		 * other (a splice targets a single container).
		 */
		loadTwo() {
			renderHTML( '[data-testid="slot-a"]', ITEM_A );
			renderHTML( '[data-testid="slot-b"]', ITEM_B );
		},
		shrink() {
			renderHTML( '[data-testid="slot-a"]', ITEM_A, {
				mode: 'inner',
			} );
		},
		loadOne() {
			renderHTML( '[data-testid="slot-a"]', ITEM_A );
		},
		grow() {
			renderHTML( '[data-testid="slot-b"]', ITEM_B );
		},
		navigate: withSyncEvent( function* ( event ) {
			event.preventDefault();
			const { actions } =
				yield import( '@wordpress/interactivity-router' );
			yield actions.navigate( event.target.href );
		} ),
	},
} );

function* loadFragment( selector ) {
	const target = document.querySelector( selector );
	if ( ! target ) {
		return;
	}
	const { ref } = getElement();
	const request = {};
	const generation = navigationGeneration;
	requestsByTarget.set( target, request );
	const response = yield fetch( ref.dataset.fragmentUrl );
	const html = yield response.json();
	if (
		requestsByTarget.get( target ) !== request ||
		navigationGeneration !== generation ||
		! target.isConnected ||
		document.querySelector( selector ) !== target
	) {
		return;
	}
	if ( renderHTML( target, html, { mode: ref.dataset.mode ?? 'append' } ) ) {
		state.isHydrated = 'yes';
	}
}

/*
 * The NESTED island's own store. The nested island fragment carries
 * `data-wp-interactive="test/render-html/nested"`, so its directives
 * (including content spliced into a container inside it) resolve here.
 */
const { state: nestedState } = store( 'test/render-html/nested', {
	state: { count: 0, initCount: 0 },
	callbacks: {
		initOnce() {
			nestedState.initCount += 1;
		},
	},
	actions: {
		inc() {
			nestedState.count += 1;
		},
	},
} );
