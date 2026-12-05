# Client API

Apart from the store function, there are also some methods that allows the developer to access data on their store functions.

-   [`getContext()`](#getcontext)
-   [`getElement()`](#getelement)
-   [`getServerContext()`](#getservercontext)
-   [`getServerState()`](#getserverstate)

## getContext()

Retrieves the context inherited by the element evaluating a function from the store. The returned value depends on the element and the namespace where the function calling `getContext()` exists. It can also take an optional namespace argument to retrieve the context of a specific interactive region.

```js
const context = getContext( 'namespace' );
```

-   `namespace` (optional): A string that matches the namespace of an interactive region. If not provided, it retrieves the context of the current interactive region.

```php
// render.php
<div data-wp-interactive="myPlugin" data-wp-context='{ "isOpen": false }'>
	<button data-wp-on--click="actions.log">Log</button>
</div>
```

```js
// store
import { store, getContext } from '@wordpress/interactivity';

store( 'myPlugin', {
	actions: {
		log: () => {
			const context = getContext();
			// Logs "false"
			console.log( 'context => ', context.isOpen );

			// With namespace argument.
			const myPluginContext = getContext( 'myPlugin' );
			// Logs "false"
			console.log( 'myPlugin isOpen => ', myPluginContext.isOpen );
		},
	},
} );
```

## getElement()

Retrieves a representation of the element that the action is bound to or called from. Such representation is read-only, and contains a reference to the DOM element, its props and a local reactive state.
It returns an object with two keys:

### ref

`ref` is the reference to the DOM element as an [HTMLElement](https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement). It is equivalent to `useRef` in Preact or React, so it can be `null` when `ref` has not been attached to the actual DOM element yet, i.e., when it is being hydrated or mounted.

### attributes

`attributes` is an object that contains the attributes of the element. In the button example:

```js
// store
import { store, getElement } from '@wordpress/interactivity';

store( 'myPlugin', {
	actions: {
		log: () => {
			const element = getElement();
			// Logs attributes
			console.log( 'element attributes => ', element.attributes );
		},
	},
} );
```

The code will log:

```json
{
	"data-wp-on--click": 'actions.log',
	"children": ['Log'],
	"onclick": event => { evaluate(entry, event); }
}
```

## getServerContext()

This function is analogous to `getContext()`, but with 2 key differences:

1. Whenever [`actions.navigate()`](https://developer.wordpress.org/block-editor/reference-guides/packages/packages-interactivity-router/#actions) from [`@wordpress/interactivity-router`](https://developer.wordpress.org/block-editor/reference-guides/packages/packages-interactivity-router/) is called, the object returned by `getServerContext()` is updated. This is useful when you want to update the context of a block based on **new** context coming from the page loaded via `actions.navigate()`. This new context is embedded in the HTML of the page loaded via `actions.navigate()`.
2. The object returned by `getServerContext()` is a deep clone (snapshot) of the server context, so modifying it will not affect the original server data.

The server context cannot be directly used in directives, but you can use callbacks to subscribe to its changes.

```js
const serverContext = getServerContext( 'namespace' );
```

-   `namespace` (optional): A string that matches the namespace of an interactive region. If not provided, it retrieves the server context of the current interactive region.

Example usage:

```js
store( 'myPlugin', {
	callbacks: {
		updateServerContext() {
			const context = getContext();
			const serverContext = getServerContext();
			// Override some property with the new value that came from the server.
			context.overridableProp = serverContext.overridableProp;
		},
	},
} );
```

## getServerState()

Retrieves the server state of an interactive region.

This function serves the same purpose as `getServerContext()`, but it returns the **state** instead of the **context**.

The object returned is a deep clone (snapshot) of the server state, so modifying it will not affect the original server data. It includes the state defined in PHP with `wp_interactivity_state()`. When using [`actions.navigate()`](https://developer.wordpress.org/block-editor/reference-guides/packages/packages-interactivity-router/#actions) from [`@wordpress/interactivity-router`](https://developer.wordpress.org/block-editor/reference-guides/packages/packages-interactivity-router/), the object returned by `getServerState()` is updated to reflect the changes in its properties, without affecting the state returned by `store()`. Directives can subscribe to those changes to update the state if needed.

```js
const serverState = getServerState( 'namespace' );
```

-   `namespace` (optional): A string that matches the namespace of an interactive region. If not provided, it retrieves the server state of the current interactive region.

Example usage:

```js
const { state } = store( 'myStore', {
	callbacks: {
		updateServerState() {
			const serverState = getServerState();
			// Override some property with the new value that came from the server.
			state.overridableProp = serverState.overridableProp;
		},
	},
} );
```

## How server context and state merging works during navigation

During navigation, the data returned by both `getServerContext()` and `getServerState()` is fully replaced with the values from the new page. In contrast, the related client data (context or state) is "soft merged"—existing client-side properties are preserved, and only new properties from the server are added. This ensures that new blocks or components introduced by navigation can initialize with server-provided values, while client-side changes made by users remain intact. If you need to update existing client properties with data from the server (i.e., overwrite values), call `getServerContext()` or `getServerState()` within your callbacks and manually overwrite the relevant properties.

If you subscribe to any value returned by `getServerContext()` or `getServerState()` within a callback, that callback will be invoked on every navigation event—regardless of whether that value has changed. This makes it possible to reliably reset or update client-side data as needed whenever navigation occurs.

## withScope()

Actions can depend on the scope when they are called, e.g., when you call `getContext()` or `getElement()`.

When the Interactivity API runtime executes the actions and directive callbacks of an element, the scope is set automatically. However, if you call an action from a callback that is not executed by the runtime, like in a `setInterval()` callback, you need to ensure that the scope is properly set. Use the `withScope()` function to ensure the scope is properly set in these cases.

An example, where `actions.nextImage` would trigger an undefined error without the wrapper:

```js
store( 'mySliderPlugin', {
	callbacks: {
		initSlideShow: () => {
			setInterval(
				withScope( () => {
					actions.nextImage();
				} ),
				3_000
			);
		},
	},
} );
```

The same applies to cleanups. A cleanup returned by a `data-wp-watch` or `data-wp-init` callback, or by a [`watch()`](#watch) callback, runs without a directive scope, so `getContext()`, `getElement()` and `getServerContext()` throw inside it. To keep a scope, return the cleanup wrapped with `withScope()` from code that has the scope, such as the `data-wp-watch` or `data-wp-init` callback itself:

```js
store( 'myPlugin', {
	callbacks: {
		logRemoval: () => {
			// The element's scope is available here, so the wrapped
			// cleanup keeps it.
			return withScope( () => {
				const { name } = getContext();
				console.log( `Cleaning up ${ name }` );
			} );
		},
	},
} );
```

## withSyncEvent()

Actions that require synchronous access to the `event` object need to use the `withSyncEvent()` function to annotate their handler callback. This is necessary due to an ongoing effort to handle store actions asynchronously by default, unless they require synchronous event access. Therefore, as of Gutenberg 20.4 / WordPress 6.8 all actions that require synchronous event access need to use the `withSyncEvent()` function. Otherwise a deprecation warning will be triggered, and in a future release the behavior will change accordingly.

Only very specific event methods and properties require synchronous access, so it is advised to only use `withSyncEvent()` when necessary. The following event methods and properties require synchronous access:

-   `event.currentTarget`
-   `event.preventDefault()`
-   `event.stopImmediatePropagation()`
-   `event.stopPropagation()`

Here is an example, where one action requires synchronous event access while the other actions do not:

```js
// store
import { store, withSyncEvent } from '@wordpress/interactivity';

store( 'myPlugin', {
	actions: {
		// `event.preventDefault()` requires synchronous event access.
		preventNavigation: withSyncEvent( ( event ) => {
			event.preventDefault();
		} ),

		// `event.target` does not require synchronous event access.
		logTarget: ( event ) => {
			console.log( 'event target => ', event.target );
		},

		// Not using `event` at all does not require synchronous event access.
		logSomething: () => {
			console.log( 'something' );
		},
	},
} );
```

You can also use `withSyncEvent()` with generator functions (async actions). This is useful when you need both synchronous event access and asynchronous operations:

```js
import { store, withSyncEvent } from '@wordpress/interactivity';

store( 'myPlugin', {
	actions: {
		// Combining withSyncEvent with a generator function for async operations.
		navigate: withSyncEvent( function* ( event ) {
			event.preventDefault();
			const { actions } = yield import(
				'@wordpress/interactivity-router'
			);
			yield actions.navigate( event.target.href );
		} ),
	},
} );
```

## watch()

Subscribes to changes in any signal accessed inside the callback, re-running the callback whenever those signals change. Returns a cleanup function to stop watching.

Unlike `data-wp-watch`, which is a directive tied to a DOM element's lifecycle, the `watch()` function is a programmatic API that can be used anywhere in your JavaScript code, independently of the DOM.

The callback runs without a directive scope, even when you call `watch()` from inside an action or a callback that has one. `getContext()` and `getElement()` are therefore not available inside it, and calling them throws, exactly as it does in a `setTimeout()` callback. Use `watch()` for work that only reads the store, and `data-wp-watch` when the callback needs the element or its context.

```js
import { store, watch } from '@wordpress/interactivity';

const { state } = store( 'myPlugin', {
	state: {
		counter: 0,
	},
	actions: {
		increment: () => {
			state.counter++;
		},
	},
} );

// Watch for changes to any state accessed inside the callback.
watch( () => {
	console.log( 'Counter is ' + state.counter );
} );

// The callback runs immediately and logs "Counter is 0".
// Each time `state.counter` changes, it will re-run.
```

The `watch()` function returns an `unwatch` function that, when called, stops the watcher and prevents further re-runs:

```js
const unwatch = watch( () => {
	console.log( 'Counter is ' + state.counter );
} );

// At a later point, when you want to stop watching:
unwatch();
```

The callback passed to `watch()` can also return a cleanup function. This cleanup function runs just before the callback re-executes due to a signal change, and also when the watcher is disposed of via `unwatch()`:

```js
const unwatch = watch( () => {
	const handler = () => {
		/* ... */
	};
	document.addEventListener( 'click', handler );

	// This cleanup runs before the next re-execution, or when
	// `unwatch()` is called.
	return () => {
		document.removeEventListener( 'click', handler );
	};
} );
```

Like the callback, the cleanup runs without a directive scope, even when an action of an element triggers the re-run or the `unwatch()` call. To keep a scope, wrap it with [`withScope()`](#withscope) in code that has one, such as an action, and return the wrapped function:

```js
store( 'myPlugin', {
	actions: {
		startWatching: () => {
			// Wrapped here, where the action's scope is available.
			const cleanup = withScope( () => {
				const { name } = getContext();
				console.log( `Stopped watching for ${ name }` );
			} );

			watch( () => {
				console.log( 'Counter is ' + state.counter );
				return cleanup;
			} );
		},
	},
} );
```

