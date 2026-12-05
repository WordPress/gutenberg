# Directives and Store

<div class="callout callout-alert">
Interactivity API is only available for WordPress 6.5 and above.
</div>

To add interactions to blocks using the Interactivity API, developers can use:

-   **Directives:** Added to the markup to add specific behavior to the DOM elements of the block
-   **Store:** Contains the logic and data (state, actions, side effects, etc.) needed for the behavior

DOM elements are connected to data stored in the state and context through directives. If data in the state or context change directives will react to those changes, updating the DOM accordingly (see [diagram](https://excalidraw.com/#json=T4meh6lltJh6TCX51NTIu,DmIhxYSGFTL_ywZFbsmuSw)).

![State & Directives](https://make.wordpress.org/core/files/2024/02/interactivity-state-directives.png)

## What are directives?

Directives are custom attributes that are added to the markup of your block to add behavior to its DOM elements. This can be done in the `render.php` file (for dynamic blocks) or the `save.js` file (for static blocks).

Interactivity API directives use the `data-` prefix. Here's an example of directives used in HTML markup.

```html
<div
	data-wp-interactive="myPlugin"
	data-wp-context='{ "isOpen": false }'
	data-wp-watch="callbacks.logIsOpen"
>
	<button
		data-wp-on--click="actions.toggle"
		data-wp-bind--aria-expanded="context.isOpen"
		aria-controls="p-1"
	>
		Toggle
	</button>

	<p id="p-1" data-wp-bind--hidden="!context.isOpen">
		This element is now visible!
	</p>
</div>
```

Directives can also be injected dynamically using the [HTML Tag Processor](https://make.wordpress.org/core/2023/03/07/introducing-the-html-api-in-wordpress-6-2).

With directives, you can directly manage interactions such as side effects, state, event handlers, attributes, or content.

## List of Directives

### `wp-interactive`

The `wp-interactive` directive "activates" the interactivity for the DOM element and its children through the Interactivity API (directives and store). The directive includes a namespace to reference a specific store, that can be set as a `string` or an `object`.

```html
<!-- Let's make this element and its children interactive and set the namespace -->
<div
	data-wp-interactive="myPlugin"
	data-wp-context='{ "myColor" : "red", "myBgColor": "yellow" }'
>
	<p>
		I'm interactive now,
		<span data-wp-style--background-color="context.myBgColor"
			>and I can use directives!</span
		>
	</p>
	<div>
		<p>
			I'm also interactive,
			<span data-wp-style--color="context.myColor"
				>and I can also use directives!</span
			>
		</p>
	</div>
</div>

<!-- This is also valid -->
<div
	data-wp-interactive='{ "namespace": "myPlugin" }'
	data-wp-context='{ "myColor" : "red", "myBgColor": "yellow" }'
>
	<p>
		I'm interactive now,
		<span data-wp-style--background-color="context.myBgColor"
			>and I can use directives!</span
		>
	</p>
	<div>
		<p>
			I'm also interactive,
			<span data-wp-style--color="context.myColor"
				>and I can also use directives!</span
			>
		</p>
	</div>
</div>
```

<div class="callout callout-info">
  The use of <code>data-wp-interactive</code> is a requirement for the Interactivity API "engine" to work. In the following examples the <code>data-wp-interactive</code> has not been added for the sake of simplicity.
</div>

### `wp-context`

It provides a **local** state available to a specific HTML node and its children.

The `wp-context` directive accepts a stringified JSON as a value.

```php
// render.php
<div data-wp-context='{ "post": { "id": <?php echo $post->ID; ?> } }' >
  <button data-wp-on--click="actions.logId" >
    Click Me!
  </button>
</div>
```

<details>
  <summary><em>See store used with the directive above</em></summary>

```js
store( 'myPlugin', {
	actions: {
		logId: () => {
			const { post } = getContext();
			console.log( post.id );
		},
	},
} );
```

</details>

Different contexts can be defined at different levels, and deeper levels will merge their own context with any parent one:

```html
<div data-wp-context='{ "foo": "bar" }'>
	<span data-wp-text="context.foo"><!-- Will output: "bar" --></span>

	<div data-wp-context='{ "bar": "baz" }'>
		<span data-wp-text="context.foo"><!-- Will output: "bar" --></span>

		<div data-wp-context='{ "foo": "bob" }'>
			<span data-wp-text="context.foo"><!-- Will output: "bob" --></span>
		</div>
	</div>
</div>
```

### `wp-bind`

This directive allows setting HTML attributes on elements based on a boolean or string value. It follows the syntax `data-wp-bind--attribute`.

```html
<li data-wp-context='{ "isMenuOpen": false }'>
	<button
		data-wp-on--click="actions.toggleMenu"
		data-wp-bind--aria-expanded="context.isMenuOpen"
	>
		Toggle
	</button>
	<div data-wp-bind--hidden="!context.isMenuOpen">
		<span>Title</span>
		<ul>
			SUBMENU ITEMS
		</ul>
	</div>
</li>
```

<details>
  <summary><em>See store used with the directive above</em></summary>

```js
store( 'myPlugin', {
	actions: {
		toggleMenu: () => {
			const context = getContext();
			context.isMenuOpen = ! context.isMenuOpen;
		},
	},
} );
```

</details>

The `wp-bind` directive is executed:

-   When the element is created
-   Each time there's a change on any of the properties of the `state` or `context` involved in getting the final value of the directive (inside the callback or the expression passed as reference)

When `wp-bind` directive references a callback to get its final value:

-   The `wp-bind` directive will be executed each time there's a change on any of the properties of the `state` or `context` used inside this callback.
-   The returned value in the callback function is used to change the value of the associated attribute.

The `wp-bind` will do different things when the DOM element is applied, depending on its value:

-   If the value is `true`, the attribute is added: `<div attribute>`
-   If the value is `false`, the attribute is removed: `<div>`
-   If the value is a string, the attribute is added with its value assigned: `<div attribute="value">`
-   If the attribute name starts with `aria-` or `data-` and the value is boolean (either `true` or `false`), the attribute is added to the DOM with the boolean value assigned as a string: `<div aria-attribute="true">`

Event handler attributes cannot be bound: a directive whose suffix starts with `on`, like `data-wp-bind--onclick`, is ignored. Use the [`wp-on`](#wp-on) directive to attach an event handler.

### `wp-class`

This directive adds or removes a class to an HTML element, depending on a boolean value. It follows the syntax `data-wp-class--classname`.

```html
<div>
	<li
		data-wp-context='{ "isSelected": false }'
		data-wp-on--click="actions.toggleSelection"
		data-wp-class--selected="context.isSelected"
	>
		Option 1
	</li>
	<li
		data-wp-context='{ "isSelected": false }'
		data-wp-on--click="actions.toggleSelection"
		data-wp-class--selected="context.isSelected"
	>
		Option 2
	</li>
</div>
```

<details>
  <summary><em>See store used with the directive above</em></summary>

```js
store( 'myPlugin', {
	actions: {
		toggleSelection: () => {
			const context = getContext();
			context.isSelected = ! context.isSelected;
		},
	},
} );
```

</details>

The `wp-class` directive is executed:

-   When the element is created
-   Each time there's a change on any of the properties of the `state` or `context` involved in getting the final value of the directive (inside the callback or the expression passed as reference)

The boolean value received by the directive is used to toggle (add when `true` or remove when `false`) the associated class name from the `class` attribute.

It's important to note that when using the `wp-class` directive, it's recommended to use kebab-case for class names instead of camelCase. This is because HTML attributes are not case-sensitive, and HTML will treat `data-wp-class--isDark` the same as `data-wp-class--isdark` or `DATA-WP-CLASS--ISDARK`.

So, for example, use the class name `is-dark` instead of `isDark` and `data-wp-class--is-dark` instead of `data-wp-class--isDark`:

```html
<!-- Recommended -->
<div data-wp-class--is-dark="context.isDarkMode">
	<!-- ... -->
</div>

<!-- Not recommended -->
<div data-wp-class--isDark="context.isDarkMode">
	<!-- ... -->
</div>
```

```css
/* Recommended */
.is-dark {
	/* ... */
}

/* Not recommended */
.isDark {
	/* ... */
}
```

### `wp-style`

This directive adds or removes inline style to an HTML element, depending on its value. It follows the syntax `data-wp-style--css-property`.

```html
<div data-wp-context='{ "color": "red" }'>
	<button data-wp-on--click="actions.toggleContextColor">
		Toggle Color Text
	</button>
	<p data-wp-style--color="context.color">Hello World!</p>
</div>
```

<details>
  <summary><em>See store used with the directive above</em></summary>

```js
store( 'myPlugin', {
	actions: {
		toggleContextColor: () => {
			const context = getContext();
			context.color = context.color === 'red' ? 'blue' : 'red';
		},
	},
} );
```

</details>

The `wp-style` directive is executed:

-   When the element is created
-   Each time there's a change on any of the properties of the `state` or `context` involved in getting the final value of the directive (inside the callback or the expression passed as reference)

The value received by the directive is used to add or remove the style attribute with the associated CSS property:

-   If the value is `false`, the style attribute is removed: `<div>`
-   If the value is a string, the attribute is added with its value assigned: `<div style="css-property: value;">`

### `wp-text`

It sets the inner text of an HTML element.

```html
<div data-wp-context='{ "text": "Text 1" }'>
	<span data-wp-text="context.text"></span>
	<button data-wp-on--click="actions.toggleContextText">
		Toggle Context Text
	</button>
</div>
```

<details>
  <summary><em>See store used with the directive above</em></summary>

```js
store( 'myPlugin', {
	actions: {
		toggleContextText: () => {
			const context = getContext();
			context.text = context.text === 'Text 1' ? 'Text 2' : 'Text 1';
		},
	},
} );
```

</details>

The `wp-text` directive is executed:

-   When the element is created
-   Each time there's a change on any of the properties of the `state` or `context` involved in getting the final value of the directive (inside the callback or the expression passed as reference)

The returned value is used to change the inner content of the element: `<div>value</div>`.

### `wp-html`

It sets the inner HTML of an element from a value created with `asDangerousHTML()`, exported from `@wordpress/interactivity`. Because rendering arbitrary HTML is a security concern, a plain string is never rendered as HTML, by design: the plugin's JavaScript has to explicitly opt in.

```html
<div data-wp-interactive="myPlugin">
	<article data-wp-html="state.description">
		<p>Loading description.</p>
	</article>
</div>
```

```js
import { asDangerousHTML, store } from '@wordpress/interactivity';

store( 'myPlugin', {
	state: {
		get description() {
			return asDangerousHTML(
				'<p>A <strong>formatted</strong> description.</p>'
			);
		},
	},
} );
```

#### Unsupported entries and elements

The directive is ignored, without evaluating its reference or changing the element's content, in these cases:

-   Entries with a suffix or unique ID, such as `data-wp-html--suffix`, `data-wp-html---id`, or `data-wp-html--suffix---id`.
-   Void elements: `area`, `base`, `basefont`, `bgsound`, `br`, `col`, `embed`, `frame`, `hr`, `img`, `input`, `keygen`, `link`, `meta`, `param`, `source`, `track`, and `wbr`.
-   Text-only elements: `textarea`, `title`, `script`, `style`, `iframe`, `xmp`, `noembed`, and `noframes`.

A warning is shown in development mode. An ignored HTML binding does not itself prevent other directives on the element or its descendants from working, including nested interactive islands. Content inside an enclosing supported HTML binding remains [inert](#inert-content).

#### Values

The element shows what its reference resolves to, calling it first when it is a function:

-   A value returned by `asDangerousHTML()` renders its HTML.
-   A pending value, which is server-computed derived state that the client hasn't defined yet, keeps the current content. This is how the server-rendered fallback stays visible while a store loads.
-   The object `{ "wpServerHtml": true }`, which stands for an `asDangerousHTML()` value in the page's data, keeps the current content the same way, whether it comes from `state`, `context` or a [`data-wp-each`](#wp-each) item. It never renders anything itself: other properties it carries are ignored.
-   `null` and `undefined` empty the element. So do a path that doesn't exist and a getter or function that throws.
-   Anything else, including plain strings and other objects, empties the element, and a warning is shown in development mode.

To keep showing the fallback, return a pending value, not `null`. After [client-side navigation](/docs/reference-guides/interactivity-api/core-concepts/client-side-navigation.md), the element follows its value on the new page. When that value is pending or `{ "wpServerHtml": true }`, the element shows the content the new page's server-rendered HTML has for it, without its `<script>` elements, instead of the content it had before navigating. When it already shows that same server-rendered content, it keeps its nodes, along with any changes scripts or the visitor made to them after the page hydrated. Content on the page first loaded doesn't count as the same when a script changed it before the page hydrated, or when it holds `<noscript>` elements, which the router removes from the pages it renders. Navigating away from that page replaces such content, and so can navigating back to it. Two kinds of elements keep their content instead: elements outside every [router region](/docs/reference-guides/interactivity-api/core-concepts/client-side-navigation.md#router-regions), because navigation doesn't render them, and elements inside [`data-wp-each`](#wp-each) items, because the client renders the items from its own list.

#### Inert content

For supported HTML bindings inside an interactive region (an element with `data-wp-interactive`, or any of its descendants), the Interactivity API doesn't process the directives or hydrate the interactive islands within the element's content. This covers the server-rendered fallback and the inserted HTML alike. Outside any interactive region, the attribute does nothing and the element is plain markup. Client-side navigation ignores router regions in this content too; see [Where to place router regions](/docs/reference-guides/interactivity-api/core-concepts/client-side-navigation.md#where-to-place-router-regions).

#### Conflicts with other directives

On the same element as `data-wp-text`, `data-wp-each` or `data-wp-router-region`, `data-wp-html` is ignored, and the element behaves as it does without it. A warning is shown in development mode.

#### Security contract

-   **`asDangerousHTML()` does not sanitize.** It performs no processing at all on the HTML it's given — the same responsibility a developer takes on using React's `dangerouslySetInnerHTML`. Treating untrusted input as trusted here is an XSS risk. Never pass it raw user-supplied content or a `context` value directly: `context` is meant for selecting *which* trusted markup to show (e.g. an ID or a flag), while the actual HTML should come from `state`, computed by your plugin's own code from a source it trusts (its own bundled markup, or a response from an endpoint it controls).
-   **The returned value is opaque and identity-based, not content-based.** It carries no inspectable trace of the HTML it wraps. Adding it to `data-wp-context`, spreading it into a new object, or serializing it as JSON does not carry the "trusted" marker along with it — only a `wp-html` reference that resolves directly to the exact value `asDangerousHTML()` returned is ever rendered.
-   **Trusted Types.**
    -   The package creates no policy. Pass `asDangerousHTML( policy.createHTML( markup ) )`.
    -   A rejected value empties the element, and a warning is shown in development mode.
    -   The fallback of an element the client creates, such as a [`data-wp-each`](#wp-each) item or an element added by client-side navigation, and the new page's server-rendered content that an element shows after client-side navigation, are copied into the element as nodes, not as strings, so copying them calls no Trusted Types policy, default policy included. A default policy that transforms, filters or rejects HTML isn't called for them. On the page first loaded, they appear as the server rendered them. After client-side navigation, they appear as the router parsed the new page, and that parse of the whole page does go through the default policy. Don't rely on a policy to prepare fallback markup: it isn't sanitized, apart from leaving out `<script>` elements, so write it as you want it shown, from content you trust. This doesn't change values from `asDangerousHTML()`, which the browser still checks when they are rendered.
-   **"Inert" means inert to the Interactivity API only.** The inserted content is still live browser HTML. Content that isn't safe to render as HTML isn't made safe by going through `wp-html`.

### `wp-on`

<div class="callout callout-info">
  This directive runs asynchronously by default to improve performance. If you need synchronous access to the <code>event</code> object, use <a href="#withsyncevent"><code>withSyncEvent()</code></a> to wrap your action. For async actions that also need synchronous event access, you can combine <code>withSyncEvent()</code> with a <a href="#async-actions">generator function</a> that yields to the main thread after calling the synchronous API.
</div>

This directive runs code on dispatched DOM events like `click` or `keyup`. The syntax is `data-wp-on--[event]` (like `data-wp-on--click` or `data-wp-on--keyup`).

```html
<button data-wp-on--click="actions.logTime">Click Me!</button>
```

<details>
  <summary><em>See store used with the directive above</em></summary>

```js
store( 'myPlugin', {
	actions: {
		logTime: () => {
			console.log( new Date() );
		},
	},
} );
```

</details>

The `wp-on` directive is executed each time the associated event is triggered.

The callback passed as the reference receives [the event](https://developer.mozilla.org/en-US/docs/Web/API/Event) (`event`), and the returned value by this callback is ignored.

You can attach several callbacks to the same event of a DOM element by using the syntax `data-wp-on--[event]---[unique-id]` (note the three hyphens before the unique ID). Everything between `data-wp-on--` and the three hyphens is used as the event name, so `data-wp-on--click--counter` listens for an event named `click--counter`, not for `click`.

```html
<button
	data-wp-on--click="actions.logTime"
	data-wp-on--click---counter="actions.countClick"
>
	Click Me!
</button>
```

### `wp-on-window`

<div class="callout callout-info">
  This directive runs asynchronously by default to improve performance. If you need synchronous access to the <code>event</code> object, use <a href="#withsyncevent"><code>withSyncEvent()</code></a> to wrap your action. For async actions that also need synchronous event access, you can combine <code>withSyncEvent()</code> with a <a href="#async-actions">generator function</a> that yields to the main thread after calling the synchronous API.
</div>

This directive allows you to attach global window events like `resize`, `copy`, and `focus` and then execute a defined callback when those happen.

[List of supported window events.](https://developer.mozilla.org/en-US/docs/Web/API/Window#events)

The syntax of this directive is `data-wp-on-window--[window-event]` (like `data-wp-on-window--resize` or `data-wp-on-window--languagechange`).

```html
<div data-wp-on-window--resize="callbacks.logWidth"></div>
```

<details>
	<summary><em>See store used with the directive above</em></summary>

```js
store( 'myPlugin', {
	callbacks: {
		logWidth() {
			console.log( 'Window width: ', window.innerWidth );
		},
	},
} );
```

</details>

The callback passed as the reference receives [the event](https://developer.mozilla.org/en-US/docs/Web/API/Event) (`event`), and the returned value by this callback is ignored. When the element is removed from the DOM, the event listener is also removed.

You can attach several callbacks to the same window event by using the syntax `data-wp-on-window--[window-event]---[unique-id]` (note the three hyphens before the unique ID), like `data-wp-on-window--resize---log-width`.

### `wp-on-document`

<div class="callout callout-info">
  This directive runs asynchronously by default to improve performance. If you need synchronous access to the <code>event</code> object, use <a href="#withsyncevent"><code>withSyncEvent()</code></a> to wrap your action. For async actions that also need synchronous event access, you can combine <code>withSyncEvent()</code> with a <a href="#async-actions">generator function</a> that yields to the main thread after calling the synchronous API.
</div>

This directive allows you to attach global document events like `scroll`, `mousemove`, and `keydown` and then execute a defined callback when those happen.

[List of supported document events.](https://developer.mozilla.org/en-US/docs/Web/API/Document#events)

The syntax of this directive is `data-wp-on-document--[document-event]` (like `data-wp-on-document--keydown` or `data-wp-on-document--selectionchange`).

```html
<div data-wp-on-document--keydown="callbacks.logKeydown"></div>
```

<details>
	<summary><em>See store used with the directive above</em></summary>

```js
store( 'myPlugin', {
	callbacks: {
		logKeydown( event ) {
			console.log( 'Key pressed: ', event.key );
		},
	},
} );
```

</details>

The callback passed as the reference receives [the event](https://developer.mozilla.org/en-US/docs/Web/API/Event) (`event`), and the returned value by this callback is ignored. When the element is removed from the DOM, the event listener is also removed.

You can attach several callbacks to the same document event by using the syntax `data-wp-on-document--[document-event]---[unique-id]` (note the three hyphens before the unique ID), like `data-wp-on-document--keydown---log-key`.

### `wp-watch`

It runs a callback **when the node is created and runs it again when the state or context changes**.

You can attach several side effects to the same DOM element by using the syntax `data-wp-watch---[unique-id]` (note the three hyphens before the unique ID).

The `unique-id` doesn't need to be unique globally. It just needs to be different from the other unique IDs of the `wp-watch` directives of that DOM element.

```html
<div data-wp-context='{ "counter": 0 }' data-wp-watch="callbacks.logCounter">
	<p>Counter: <span data-wp-text="context.counter"></span></p>
	<button data-wp-on--click="actions.increaseCounter">+</button>
	<button data-wp-on--click="actions.decreaseCounter">-</button>
</div>
```

<details>
  <summary><em>See store used with the directive above</em></summary>

```js
store( 'myPlugin', {
	actions: {
		increaseCounter: () => {
			const context = getContext();
			context.counter++;
		},
		decreaseCounter: () => {
			const context = getContext();
			context.counter--;
		},
	},
	callbacks: {
		logCounter: () => {
			const { counter } = getContext();
			console.log( 'Counter is ' + counter + ' at ' + new Date() );
		},
	},
} );
```

</details>

The `wp-watch` directive is executed:

-   When the element is created
-   Each time that any of the properties of the `state` or `context` used inside the callback changes

The `wp-watch` directive can return a function. If it does, the returned function is used as cleanup logic, i.e., it will run just before the callback runs again, and it will run again when the element is removed from the DOM.

The callback runs in the element's directive scope, but the cleanup does not. Return the cleanup wrapped with [`withScope()`](#withscope) to keep the element's scope.

As a reference, some use cases for this directive may be:

-   Logging
-   Changing the title of the page
-   Setting the focus on an element with `.focus()`.
-   Changing the state or context when certain conditions are met

If you need a similar reactive callback that is not tied to a specific DOM element but runs at the store level, you can use the [`watch()` function](#watch).

### `wp-init`

This directive runs a callback **only when the node is created**.

You can attach several `wp-init` to the same DOM element by using the syntax `data-wp-init---[unique-id]` (note the three hyphens before the unique ID).

The `unique-id` doesn't need to be unique globally. It just needs to be different from the other unique IDs of the `wp-init` directives of that DOM element.

```html
<div data-wp-init="callbacks.logTimeInit">
	<p>Hi!</p>
</div>
```

Here's another example with several `wp-init` directives on the same DOM element.

```html
<form
	data-wp-init---log="callbacks.logTimeInit"
	data-wp-init---focus="callbacks.focusFirstElement"
>
	<input type="text" />
</form>
```

<details>
  <summary><em>See store used with the directive above</em></summary>

```js
import { store, getElement } from '@wordpress/interactivity';

store( 'myPlugin', {
	callbacks: {
		logTimeInit: () => console.log( `Init at ` + new Date() ),
		focusFirstElement: () => {
			const { ref } = getElement();
			ref.querySelector( 'input:first-child' ).focus();
		},
	},
} );
```

</details>

The `wp-init` can return a function. If it does, the returned function will run when the element is removed from the DOM. As with `wp-watch`, the returned function runs without a directive scope: return it wrapped with [`withScope()`](#withscope) to keep the element's scope.

### `wp-run`

This directive runs the passed callback **during the node's render execution**.

You can use and compose hooks like `useState`, `useWatch`, or `useEffect` inside the passed callback and create your own logic, providing more flexibility than previous directives.

You can attach several `wp-run` to the same DOM element by using the syntax `data-wp-run---[unique-id]` (note the three hyphens before the unique ID).

The `unique-id` doesn't need to be unique globally. It just needs to be different from the other unique IDs of the `wp-run` directives of that DOM element.

```html
<div data-wp-run="callbacks.logInView">
	<p>Hi!</p>
</div>
```

<details>
  <summary><em>See store used with the directive above</em></summary>

```js
import {
	getElement,
	store,
	useState,
	useEffect,
} from '@wordpress/interactivity';

// Unlike `data-wp-init` and `data-wp-watch`, you can use any hooks inside
// `data-wp-run` callbacks.
const useInView = () => {
	const [ inView, setInView ] = useState( false );
	useEffect( () => {
		const { ref } = getElement();
		const observer = new IntersectionObserver( ( [ entry ] ) => {
			setInView( entry.isIntersecting );
		} );
		observer.observe( ref );
		return () => ref && observer.unobserve( ref );
	}, [] );
	return inView;
};

store( 'myPlugin', {
	callbacks: {
		logInView: () => {
			const isInView = useInView();
			useEffect( () => {
				if ( isInView ) {
					console.log( 'Inside' );
				} else {
					console.log( 'Outside' );
				}
			} );
		},
	},
} );
```

</details>

It's important to note that, similar to (P)React components, the `ref` from `getElement()` is `null` during the first render. To properly access the DOM element reference, you typically need to use an effect-like hook such as `useEffect`, `useInit`, or `useWatch`. This ensures that the `getElement()` runs after the component has been mounted and the `ref` is available.

### `wp-key`

The `wp-key` directive assigns a unique key to an element to help the Interactivity API identify it when iterating through arrays of elements. This becomes important if your array elements can move (e.g., due to sorting), get inserted, or get deleted. A well-chosen key value helps the Interactivity API infer what exactly has changed in the array, allowing it to make the correct updates to the DOM.

The key should be a string that uniquely identifies the element among its siblings. Typically, it is used on repeated elements like list items. For example:

```html
<ul>
	<li data-wp-key="unique-id-1">Item 1</li>
	<li data-wp-key="unique-id-2">Item 2</li>
</ul>
```

But it can also be used on other elements:

```html
<div>
	<a data-wp-key="previous-page" ...>Previous page</a>
	<a data-wp-key="next-page" ...>Next page</a>
</div>
```

When the list is re-rendered, the Interactivity API will match elements by their keys to determine if an item was added/removed/reordered. Elements without keys might be recreated unnecessarily.

The key only needs to be unique among its **siblings** (the items of the same list). Two elements in different lists may share a key value without issue.

When content is added dynamically with [`renderHTML()`](#renderhtml) into an existing island, elements without `data-wp-key` get an auto-generated key in every mode except `append`, so new content never takes over an existing element.

Router navigation matches region content by key too: `data-wp-key` items that don't match anything in the current tree mount fresh, while unkeyed items are matched by position and keep their state.

### `wp-each`

The `wp-each` directive is intended to render a list of elements. The directive can be used in `<template>` tags, being the value a path to an array stored in the global state or the context. The content inside the `<template>` tag is the template used to render each of the items.

Each item is included in the context under the `item` name by default, so directives inside the template can access the current item.

For example, let's consider the following HTML.

```html
<ul data-wp-context='{ "list": [ "hello", "hola", "olá" ] }'>
	<template data-wp-each="context.list">
		<li data-wp-text="context.item"></li>
	</template>
</ul>
```

It would generate the following output:

```html
<ul data-wp-context='{ "list": [ "hello", "hola", "olá" ] }'>
	<li data-wp-text="context.item">hello</li>
	<li data-wp-text="context.item">hola</li>
	<li data-wp-text="context.item">olá</li>
</ul>
```

The prop that holds the item in the context can be changed by passing a suffix to the directive name. In the following example, the default prop changes from `item` to `greeting`.

```html
<ul data-wp-context='{ "list": [ "hello", "hola", "olá" ] }'>
	<template data-wp-each--greeting="context.list">
		<li data-wp-text="context.greeting"></li>
	</template>
</ul>
```

By default, it uses each element as the key for the rendered nodes, but you can also specify a path to retrieve the key if necessary, e.g., when the list contains objects.

For that, you must use `data-wp-each-key` in the `<template>` tag and not `data-wp-key` inside the template content. This is because `data-wp-each` creates a context provider wrapper around each rendered item, and those wrappers are the ones that need the `key` property.

```html
<ul
	data-wp-context='{
  "list": [
    { "id": "en", "value": "hello" },
    { "id": "es", "value": "hola" },
    { "id": "pt", "value": "olá" }
  ]
}'
>
	<template
		data-wp-each--greeting="context.list"
		data-wp-each-key="context.greeting.id"
	>
		<li data-wp-text="context.greeting.value"></li>
	</template>
</ul>
```

### `wp-each-child`

For server-side rendered lists, another directive called `data-wp-each-child` ensures hydration works as expected. This directive is added automatically when the directive is processed on the server.

```html
<ul data-wp-context='{ "list": [ "hello", "hola", "olá" ] }'>
	<template data-wp-each--greeting="context.list">
		<li data-wp-text="context.greeting"></li>
	</template>
	<li data-wp-each-child>hello</li>
	<li data-wp-each-child>hola</li>
	<li data-wp-each-child>olá</li>
</ul>
```

Inside an interactive region, interactive islands inside server-rendered `data-wp-each-child` items aren't hydrated on their own. They initialize as part of the items the list renders.

## `renderHTML()`

The `renderHTML()` function renders an HTML string into the live DOM, processing all Interactivity API directives on it. It is commonly used to add server-rendered content dynamically — for example, prepend a new post to a feed, load more posts appended to the bottom, or a filtered list re-rendered in place.

```js
import { renderHTML } from '@wordpress/interactivity';

const res = await fetch( '/wp-json/my-plugin/v1/posts' );
renderHTML( '#feed', await res.text() );
```

The container can be an element or a CSS selector. It must be inside an island (`[data-wp-interactive]`), be an island itself, or receive markup that contains islands. Router regions are supported.

Some containers are rejected because something else owns their content:

- **An island root** (an element with `data-wp-interactive` and no interactive ancestor) rejects `before` and `after`. `replace` requires exactly one `data-wp-interactive` element, ignoring whitespace and comments; `append`, `prepend` and `inner` edit the root's children. A matching `data-wp-key` keeps its element and client state. To insert beside an island, or to replace it with other markup, target its parent element. A router region that the router attaches to a parent alongside other regions cannot be replaced on its own; target the parent instead.
- **The content of a [`data-wp-html`](#wp-html) element.** The directive owns it, so a container inside it is rejected, and so are `append`, `prepend` and `inner` on the element itself.
- **The children of a [`data-wp-text`](#wp-text) element.** The directive replaces them on every render, so `append`, `prepend` and `inner` on the element are rejected.
- **The items of a [`data-wp-each`](#wp-each) list.** The list renders them from its template, so every operation on an item or inside one is rejected. Update the list's state instead.
- **A `<template>` element.** It is not a supported container. Use its parent or another element in the document.

`renderHTML()` does not sanitize the HTML it receives. Only pass markup you trust, such as a response from your own server. Markup with inline event handler attributes, such as `onclick`, is rejected; use [`data-wp-on`](#wp-on) instead.

`renderHTML()` returns `true` when an operation is accepted, including an accepted no-op, and `false` when it is rejected, for example when no island is found, the container is no longer in the document, or the mode is not supported for that container. The reason is logged to the console the first time it occurs when `SCRIPT_DEBUG` is enabled. A missing selector match throws.

The caller owns asynchronous request ordering. Capture the intended target before fetching and check that it is still the intended target and that the response belongs to the current request before calling `renderHTML()`. A navigation can finish before the fetch resolves, so a response started for the outgoing page must be discarded even though no navigation is in flight when `renderHTML()` is called. Invalidate pending requests when navigation supersedes them. The synchronous renderer cannot distinguish an old response from a current one; aborting a request does not replace the final commit check.

```js
const target = document.querySelector( selector );
const request = ++state.request;
const response = yield fetch( url );
if ( request === state.request && target.isConnected ) {
	renderHTML( target, yield response.text() );
}
```

Bump `state.request` when navigation starts to discard in-flight responses.

Inserted markup is temporary: it lasts until a navigation replaces its router region. The router keeps the page as it was first prepared, so returning to a page shows that content without later insertions, as a full reload would. To keep inserted content across navigation, insert it again after the navigation.

### Modes

The `mode` option controls where the parsed HTML is inserted:

- `append` (default): as the container's last children.
- `prepend`: as the container's first children.
- `before`: as siblings immediately before the container.
- `after`: as siblings immediately after the container.
- `inner`: replaces the container's children.
- `replace`: replaces the container itself.

Empty HTML is accepted in `append`, `prepend`, `before` and `after` as a no-op. Inside an island, `inner` clears the container's children and `replace` removes a container below the island root. An island root still requires exactly one `data-wp-interactive` element for `replace`.

### List identity

When the new content contains repeated elements, the Interactivity API matches them against the existing elements by key, so it can decide whether an item is new, reused, or removed.

An explicit `data-wp-key` defines item identity during server hydration, insertion, refresh and router navigation. An `id` attribute does not define a key. Matching explicit keys retain the element and client context without repeating `data-wp-init`; keys that match no current item mount fresh.

When splicing into an existing island, every mode except `append` gives unkeyed inserted items auto-generated keys. Insertion preserves existing items, while unkeyed `inner` and `replace` content mounts fresh with its own context and `data-wp-init`. `append` is safe without keys because its new items follow the existing items.

Use the same `data-wp-key` on server-rendered content and subsequent markup for the same entity. Router navigation does not assign synthetic insertion keys: unkeyed destination elements can reuse existing elements by position, retaining client context and focus even when their `id` or content differs. This is existing router behavior, unchanged by `renderHTML()`. Use explicit keys when entity identity matters.

#### Known limitations

- **Unkeyed refreshes remount.** `inner`/`replace` content without `data-wp-key` mounts fresh, including content with an `id`. `data-wp-init` runs, client context resets, and focus is lost when the focused element is removed. Auto-generated keys are unique to each insertion and cannot identify an entity across refreshes.
- **Duplicate deliveries are not deduplicated.** If the same entity arrives twice (e.g. a push race), a second copy is rendered even with a matching `data-wp-key`. The key distinguishes items; it does not merge duplicates. This describes existing Interactivity API behavior; `renderHTML()` does not change it.

## Values of directives are references to store properties

The value assigned to a directive is a string pointing to a specific state, action, or side effect.

In the following example, a getter is used to define the `state.isPlaying` derived value.

```js
const { state } = store( 'myPlugin', {
	state: {
		currentVideo: '',
		get isPlaying() {
			return state.currentVideo !== '';
		},
	},
} );
```

And then, the string value `"state.isPlaying"` is used to assign the result of this selector to `data-wp-bind--hidden`.

```html
<div data-wp-bind--hidden="!state.isPlaying" ...>
	<iframe ...></iframe>
</div>
```

The `!` operator negates the referenced value. It only works with values, such as state, context, or derived state defined with a getter. If the reference points to a function, such as an action or a callback, the function is not called and the directive receives `undefined` instead (with a warning when `SCRIPT_DEBUG` is enabled). To negate the result of a computation, define it as derived state with a getter and negate that.

These values assigned to directives are **references** to a particular property in the store. They are wired to the directives automatically so that each directive “knows” what store element refers to, without any additional configuration.

Note that, by default, references point to properties in the current namespace, which is the one specified by the closest ancestor with a `data-wp-interactive` attribute. If you need to access a property from a different namespace, you can explicitly set the namespace where the property accessed is defined. The syntax is `namespace::reference`, replacing `namespace` with the appropriate value.

The example below is getting `state.isPlaying` from `otherPlugin` instead of `myPlugin`:

```html
<div data-wp-interactive="myPlugin">
	<div data-wp-bind--hidden="otherPlugin::!state.isPlaying" ...>
		<iframe ...></iframe>
	</div>
</div>
```

## The store

The store is used to create the logic (actions, side effects, etc.) linked to the directives and the data used inside that logic (state, derived state, etc.).

**The store is usually created in the `view.js` file of each block**, although the state can be initialized from the `render.php` of the block.

### Elements of the store

#### State

It defines data available to the HTML nodes of the page. It is important to differentiate between two ways to define the data:

-   **Global state**: It is defined using the `store()` function with the `state` property, and the data is available to all the HTML nodes of the page.
-   **Context/Local State**: It is defined using the `data-wp-context` directive in an HTML node, and the data is available to that HTML node and its children. It can be accessed using the `getContext` function inside of an action, derived state or side effect.

```html
<div data-wp-context='{ "someText": "Hello World!" }'>
	<!-- Access global state -->
	<span data-wp-text="state.someText"></span>

	<!-- Access local state (context) -->
	<span data-wp-text="context.someText"></span>
</div>
```

```js
const { state } = store( 'myPlugin', {
	state: {
		someText: 'Hello Universe!',
	},
	actions: {
		someAction: () => {
			state.someText; // Access or modify global state - "Hello Universe!"

			const context = getContext();
			context.someText; // Access or modify local state (context) - "Hello World!"
		},
	},
} );
```

#### Actions

Actions are just regular JavaScript functions. Usually triggered by the `data-wp-on` directive (using event listeners) or other actions.

```ts
const { state, actions } = store( 'myPlugin', {
	actions: {
		selectItem: ( id ) => {
			const context = getContext();
			// `id` is optional here, so this action can be used in a directive.
			state.selected = id || context.id;
		},
		otherAction: () => {
			// but it can also be called from other actions.
			actions.selectItem( 123 ); // it works and type is correct
		},
	},
} );
```

<h5 id="async-actions">Async actions</h5>

Async actions should use generators instead of async/await.

In async functions, the control is passed to the function itself. The caller of the function has no way to know if the function is awaiting, and more importantly, if the await is resolved and the function has resumed execution. We need that information to be able to restore the scope.

Imagine a block that has two buttons. One lives inside a context that has `isOpen: true` and the other `isOpen: false`:

```html
<div data-wp-context='{ "isOpen": true }'>
	<button data-wp-on--click="actions.someAction">Click</button>
</div>

<div data-wp-context='{ "isOpen": false }'>
	<button data-wp-on--click="actions.someAction">Click</button>
</div>
```

If the action is async and needs to await a long delay.

-   The user clicks the first button.
-   The scope points to the first context, where `isOpen: true`.
-   The first access to `state.isOpen` is correct because `state.isOpen` is a getter that calls `getContext()`, which returns the context for the current scope.
-   The action starts awaiting a long delay.
-   Before the action resumes, the user clicks the second button.
-   The scope is changed to the second context, where `isOpen: false`.
-   The first access to `state.isOpen` in the second action is correct because `getContext()` returns the context for the current scope.
-   The second action starts awaiting a long delay.
-   The first action finishes awaiting and resumes its execution.
-   The second access to `state.isOpen` of the first action is incorrect, because the scope was changed by the second button click, so `getContext()` now returns the wrong context.

We need to be able to know when async actions start awaiting and resume operations, so we can restore the proper scope, and that's what generators do.

The store will work fine if it is written like this:

```js
const { state } = store( 'myPlugin', {
	state: {
		get isOpen() {
			return getContext().isOpen;
		},
	},
	actions: {
		someAction: function* () {
			state.isOpen; // This context is correct because it's synchronous.
			yield longDelay(); // With generators, the caller controls when to resume this function.
			state.isOpen; // This context is correct because we restored the proper scope before we resumed the function.
		},
	},
} );
```

You may want to add multiple such `yield` points in your action if it is doing a lot of work.

As mentioned above with [`wp-on`](#wp-on), [`wp-on-window`](#wp-on-window), and [`wp-on-document`](#wp-on-document), an async action should be used whenever the `async` versions of the aforementioned directives cannot be used due to the action requiring synchronous access to the `event` object. Synchronous access is required whenever the action needs to call `event.preventDefault()`, `event.stopPropagation()`, or `event.stopImmediatePropagation()`.

To ensure that the action code does not contribute to a long task, you may manually yield to the main thread after calling the synchronous event API. The Interactivity API provides the `splitTask()` function for that purpose, which implements yielding in a cross-browser compatible way. Here is an example:

```js
import { splitTask } from '@wordpress/interactivity';

store( 'myPlugin', {
	actions: {
		handleClick: withSyncEvent( function* ( event ) {
			event.preventDefault();
			yield splitTask();
			doTheWork();
		} ),
	},
} );
```

You may notice the use of the [`withSyncEvent()`](#withsyncevent) utility function in this example. This is necessary due to an ongoing effort to handle store actions asynchronously by default, unless they require synchronous event access (which this example does due to the call to `event.preventDefault()`). Otherwise a deprecation warning will be triggered, and in a future release the behavior will change accordingly.

#### Side Effects

Automatically react to state changes. Usually triggered by `data-wp-watch` or `data-wp-init` directives.

#### Derived state

They return a computed version of the state. They can access both `state` and `context`.

```js
// view.js
const { state } = store( 'myPlugin', {
	state: {
		amount: 34,
		defaultCurrency: 'EUR',
		currencyExchange: {
			USD: 1.1,
			GBP: 0.85,
		},
		get amountInUSD() {
			return state.currencyExchange[ 'USD' ] * state.amount;
		},
		get amountInGBP() {
			return state.currencyExchange[ 'GBP' ] * state.amount;
		},
	},
} );
```

### Accessing data in callbacks

The **`store`** contains all the store properties, like `state`, `actions` or `callbacks`. They are returned by the `store()` call, so you can access them by destructuring it:

```js
const { state, actions } = store( 'myPlugin', {
	// ...
} );
```

The `store()` function can be called multiple times and all the store parts will be merged together:

```js
store( 'myPlugin', {
	state: {
		someValue: 1,
	},
} );

const { state } = store( 'myPlugin', {
	actions: {
		someAction() {
			state.someValue; // = 1
		},
	},
} );
```

<div class="callout callout-info">
  All <code>store()</code> calls with the same namespace return the same references, i.e., the same <code>state</code>, <code>actions</code>, etc., containing the result of merging all the store parts passed.
</div>

-   To access the context inside an action, derived state, or side effect, you can use the `getContext` function.
-   To access the reference, you can use the `getElement` function.

```js
const { state } = store( 'myPlugin', {
	state: {
		get someDerivedValue() {
			const context = getContext();
			const { ref } = getElement();
			// ...
		},
	},
	actions: {
		someAction() {
			const context = getContext();
			const { ref } = getElement();
			// ...
		},
	},
	callbacks: {
		someEffect() {
			const context = getContext();
			const { ref } = getElement();
			// ...
		},
	},
} );
```

This approach enables some functionalities that make directives flexible and powerful:

-   Actions and side effects can read and modify the state and the context.
-   Actions and state in blocks can be accessed by other blocks.
-   Actions and side effects can do anything a regular JavaScript function can do, like access the DOM or make API requests.
-   Side effects automatically react to state changes.

### Setting the store

#### On the client side

*In the `view.js` file of each block* the developer can define both the state and the elements of the store referencing functions like actions, side effects or derived state.

The `store` method used to set the store in JavaScript can be imported from `@wordpress/interactivity`.

```js
// store
import { store, getContext } from '@wordpress/interactivity';

store( 'myPlugin', {
	actions: {
		toggle: () => {
			const context = getContext();
			context.isOpen = ! context.isOpen;
		},
	},
	callbacks: {
		logIsOpen: () => {
			const { isOpen } = getContext();
			// Log the value of `isOpen` each time it changes.
			console.log( `Is open: ${ isOpen }` );
		},
	},
} );
```

#### On the server side

The state can also be initialized on the server using the `wp_interactivity_state()` function. You would typically do this in the `render.php` file of your block (the `render.php` templates were [introduced](https://make.wordpress.org/core/2022/10/12/block-api-changes-in-wordpress-6-1/) in WordPress 6.1).

The state defined on the server with `wp_interactivity_state()` gets merged with the stores defined in the view.js files.

The `wp_interactivity_state` function receives two arguments, a `string` with the namespace that will be used as a reference and an [associative array](https://www.php.net/manual/en/language.types.array.php) containing the values.

*Example of store initialized from the server with a `state` = `{ someValue: 123 }`*

```php
// render.php
wp_interactivity_state( 'myPlugin', array (
	'someValue' => get_some_value()
));
```

Initializing the state in the server also allows you to use any WordPress API. For example, you could use the Core Translation API to translate part of your state:

```php
// render.php
wp_interactivity_state( 'favoriteMovies', array(
      "1" => array(
        "id" => "123-abc",
        "movieName" => __("someMovieName", "textdomain")
      ),
) );
```

### Private stores

A given store namespace can be marked as private, thus preventing its content to be accessed from other namespaces. The mechanism to do so is by adding a `lock` option to the `store()` call, as shown in the example below. This way, further executions of `store()` with the same locked namespace will throw an error, meaning that the namespace can only be accessed where its reference was returned from the first `store()` call. This is especially useful for developers who want to hide part of their plugin stores so it doesn't become accessible for extenders.

```js
const { state } = store(
	'myPlugin/private',
	{ state: { messages: [ 'private message' ] } },
	{ lock: true }
);

// The following call throws an Error!
store( 'myPlugin/private', {
	/* store part */
} );
```

There is also a way to unlock private stores: instead of passing a boolean, you can use a string as the `lock` value. Such a string can then be used in subsequent `store()` calls to the same namespace to unlock its content. Only the code knowing the string lock will be able to unlock the protected store namespaced. This is useful for complex stores defined in multiple JS modules.

```js
const { state } = store(
	'myPlugin/private',
	{ state: { messages: [ 'private message' ] } },
	{ lock: PRIVATE_LOCK }
);

// The following call works as expected.
store(
	'myPlugin/private',
	{
		/* store part */
	},
	{ lock: PRIVATE_LOCK }
);
```

### Store client methods

Apart from the store function, there are also some methods that allows the developer to access data on their store functions.

-   [`getContext()`](#getcontext)
-   [`getElement()`](#getelement)
-   [`getServerContext()`](#getservercontext)
-   [`getServerState()`](#getserverstate)

#### getContext()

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

#### getElement()

Retrieves a representation of the element that the action is bound to or called from. Such representation is read-only, and contains a reference to the DOM element, its props and a local reactive state.
It returns an object with two keys:

##### ref

`ref` is the reference to the DOM element as an [HTMLElement](https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement). It is equivalent to `useRef` in Preact or React, so it can be `null` when `ref` has not been attached to the actual DOM element yet, i.e., when it is being hydrated or mounted.

##### attributes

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

#### getServerContext()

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

#### getServerState()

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

#### How server context and state merging works during navigation

During navigation, the data returned by both `getServerContext()` and `getServerState()` is fully replaced with the values from the new page. In contrast, the related client data (context or state) is "soft merged"—existing client-side properties are preserved, and only new properties from the server are added. This ensures that new blocks or components introduced by navigation can initialize with server-provided values, while client-side changes made by users remain intact. If you need to update existing client properties with data from the server (i.e., overwrite values), call `getServerContext()` or `getServerState()` within your callbacks and manually overwrite the relevant properties.

If you subscribe to any value returned by `getServerContext()` or `getServerState()` within a callback, that callback will be invoked on every navigation event—regardless of whether that value has changed. This makes it possible to reliably reset or update client-side data as needed whenever navigation occurs.

### withScope()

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

### withSyncEvent()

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

### watch()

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

## Server functions

The Interactivity API comes with handy functions that allow you to initialize and reference configuration options on the server. This is necessary to feed the initial data that the Server Directive Processing will use to modify the HTML markup before it's sent to the browser. It is also a great way to leverage many of WordPress's APIs, like nonces, AJAX, and translations.

### wp_interactivity_config

`wp_interactivity_config` allows you to set or get a configuration array, referenced to a store namespace.
The configuration is also available on the client, but it is static information.

Consider it a global setting for interactions of a site, that won't be updated on user interactions.

An example of setting:

```php
	wp_interactivity_config( 'myPlugin', array( 'showLikeButton' => is_user_logged_in() ) );
```

An example of getting:

```php
  wp_interactivity_config( 'myPlugin' );
```

This config can be retrieved on the client:

```js
// view.js

const { showLikeButton } = getConfig();
```

### wp_interactivity_state

`wp_interactivity_state` allows the initialization of the global state on the server, which will be used to process the directives on the server and then will be merged with any global state defined in the client.

Initializing the global state on the server also allows you to use many critical WordPress APIs, including [AJAX](https://developer.wordpress.org/plugins/javascript/ajax/), or [nonces](https://developer.wordpress.org/plugins/javascript/enqueuing/#nonce).

The `wp_interactivity_state` function receives two arguments, a string with the namespace that will be used as a reference and an associative array containing the values.

Here is an example of passing the WP Admin AJAX endpoint with a nonce.

```php
// render.php

wp_interactivity_state(
	'myPlugin',
	array(
		'ajaxUrl' => admin_url( 'admin-ajax.php' ),
		'nonce'   => wp_create_nonce( 'myPlugin_nonce' ),
	),
);
```

```js
// view.js

const { state } = store( 'myPlugin', {
	actions: {
		*doSomething() {
			try {
				const formData = new FormData();
				formData.append( 'action', 'do_something' );
				formData.append( '_ajax_nonce', state.nonce );

				const data = yield fetch( state.ajaxUrl, {
					method: 'POST',
					body: formData,
				} ).then( ( response ) => response.json() );
				console.log( 'Server data!', data );
			} catch ( e ) {
				// Something went wrong!
			}
		},
	},
} );
```

### wp_interactivity_process_directives

`wp_interactivity_process_directives` returns the updated HTML after the directives have been processed.

It is the Core function of the Interactivity API server side rendering part, and is public so any HTML can be processed, whether it is a block or not.

This code

```php
wp_interactivity_state( 'myPlugin', array( 'greeting' => 'Hello, World!' ) );
$html_content = '<div data-wp-text="myPlugin::state.greeting"></div>';
$processed_html = wp_interactivity_process_directives( $html_content );
echo $processed_html;
```

will output:

```html
<div data-wp-text="myPlugin::state.greeting">Hello, World!</div>
```

### wp_interactivity_data_wp_context

`wp_interactivity_data_wp_context` returns a stringified JSON of a context directive.
This function is the recommended way to print the `data-wp-context` attribute in the server side rendered markup.

```php

$my_context = array(
	'counter' => 0,
	'isOpen'  => true,
);
?>
<div
 <?php echo wp_interactivity_data_wp_context( $my_context ); ?>
>
</div>
```

will output:

```html
<div data-wp-context='{"counter":0,"isOpen":true}'></div>
```
