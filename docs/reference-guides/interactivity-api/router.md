# Router

The [`@wordpress/interactivity-router`](/packages/interactivity-router/README.md) package loads content from other pages without a full page reload, a technique known as client-side navigation. Currently, the only supported mode is "region-based".

The package defines an Interactivity API store in the `core/router` namespace that exposes state and two actions, `navigate` and `prefetch`, to handle client-side navigation.

For a comprehensive guide on how client-side navigation works, see the [Client-Side Navigation](/docs/reference-guides/interactivity-api/core-concepts/client-side-navigation.md) guide. To keep blocks compatible with it, see the [Client-Side Navigation Compatibility](/docs/reference-guides/interactivity-api/core-concepts/client-side-navigation-compatibility.md) guide.

## Usage

Load the package dynamically from a block's `view.js` file to reduce the JavaScript bundle size on the initial page load:

```js
/* view.js */
import { store, withSyncEvent } from '@wordpress/interactivity';

store( 'my-namespace/myblock', {
	actions: {
		// withSyncEvent() is required because preventDefault() needs synchronous event access.
		goToPage: withSyncEvent( function* ( e ) {
			e.preventDefault();
			// Async actions are generators, so the import() is called with `yield`.
			const { actions } = yield import( '@wordpress/interactivity-router' );
			yield actions.navigate( e.target.href );
		} ),
	},
} );
```

Call `actions.navigate()` in a block's `view.js` file to navigate to another page, or bind it to a `data-wp-on--click` attribute.

## Directives

### `data-wp-router-region`

Defines a region that is updated on navigation. It requires a unique ID as its value, and must be on an element that has `data-wp-interactive` or sits inside an element that does. A router region that has neither is not updated. Regions can be placed anywhere within interactive regions, including in nested interactive elements.

```html
<div data-wp-interactive="myblock">
	<h1>Not updated on navigation</h1>
	<div data-wp-router-region="main-list">
		<!-- Updated on navigation. -->
	</div>
</div>
```

The value can be a string with the region ID, or a JSON object with an `id` and an optional `attachTo` property:

```html
<div
	data-wp-interactive="myblock"
	data-wp-router-region='{ "id": "myblock/overlay", "attachTo": "body" }'
>
	I'm in a new region!
</div>
```

The `attachTo` property is a CSS selector for the parent element where a region that is added during navigation should be rendered. This is useful for regions that do not exist on the initial page but are present on later pages, such as a modal or an overlay. On every later page, a region that the initial page declared with `attachTo` behaves as a regular router region.

See [Where to place router regions](/docs/reference-guides/interactivity-api/core-concepts/client-side-navigation.md#where-to-place-router-regions) for the full set of rules.

## Actions

### `navigate`

Navigates to the specified page. It normalizes the passed `href`, fetches the page HTML if needed, and updates any region whose content changed in the new page. It also creates a new entry in the browser session history.

If another navigation starts before this one renders its page, this navigation is abandoned: it does not render its page, change the session history, or fall back to a full page load, and its promise resolves.

```js
navigate( href: string, options: NavigateOptions = {} )
```

- `href`: The page `href`.
- `options`: Options object.
    - `force`: If `true`, forces re-fetching the URL. `navigate()` always caches the page, so if the page has been navigated to before, it is reused. Default `false`.
    - `html`: HTML string to use instead of fetching the requested URL.
    - `replace`: If `true`, replaces the current entry in the browser session history. Default `false`.
    - `timeout`: Time until the navigation is aborted, in milliseconds. Default `10000`.
    - `loadingAnimation`: Whether an animation is shown while navigating. Default `true`.
    - `screenReaderAnnouncement`: Whether a message for screen readers is announced while navigating. Default `true`.
    - `initiator`: Identifies who initiated the navigation, published on `state.initiator` while it is in flight. A nonempty string is used verbatim; `null` suppresses attribution. If omitted, the initiator is derived from the ambient directive scope.

See [Race condition protection](/docs/reference-guides/interactivity-api/core-concepts/client-side-navigation.md#race-condition-protection) for how overlapping navigations are handled.

### `prefetch`

Prefetches the page for the passed URL. The page is cached and can be used for navigation. The function normalizes the URL and stores the fetch promise internally, to avoid triggering a second fetch for an ongoing request.

```js
prefetch( url: string, options: PrefetchOptions = {} )
```

- `url`: The page `url`.
- `options`: Options object.
    - `force`: If `true`, forces fetching the URL again.
    - `html`: HTML string to use instead of fetching the requested URL.

## State

The store's state describes the current URL and the navigation itself. These properties are reactive, so reading them inside a directive or a `watch()` callback subscribes to their changes.

- `state.url` (`string`): Synchronized with the current URL.
- `state.navigating` (`boolean | undefined`): Truthy while a client-side navigation is in flight.
- `state.initiator` (`string | null | undefined`): Identifies who started the navigation that is in flight, or `null` when there is no identifiable initiator, such as back/forward traversals.

Neither `navigating` nor `initiator` is declared when the store is registered, so both read `undefined` until the first client-side navigation writes them, and on pages where the router module never loads. Consume them by truthiness (for example, `if ( state.navigating )` or `state.initiator === myRegionId`).

See [Reacting to the navigation lifecycle](/docs/reference-guides/interactivity-api/core-concepts/client-side-navigation.md#reacting-to-the-navigation-lifecycle) for the full semantics.
