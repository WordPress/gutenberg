# Prefer the Text component for typography (use-text-component)

The `Text` component from `@wordpress/ui` sets font family, font size, line height and font weight from a `variant` that follows the design system's type scale. It also guards against global `h1`–`h6` and `p` styles, such as those in wp-admin, so it needs no selectors with extra specificity or `margin: 0` resets. Its `render` prop keeps the semantic element:

```jsx
<Text variant="heading-lg" render={ <h2 /> }>
	{ title }
</Text>
```

This rule reports `h1`–`h6` and `p` elements that get these typography styles from custom CSS, because `Text` could replace the CSS.

The rule reports an element when:

-   Its `className` uses a class that sets `font`, `font-family`, `font-size`, `font-weight` or `line-height`, or includes a typography mixin from `@wordpress/base-styles` such as `heading-large` or `body-medium`, on the element itself.
-   Its `style` prop is an object that sets `font`, `fontFamily`, `fontSize`, `fontWeight` or `lineHeight`.

The rule reads the stylesheets the file imports with a relative path:

-   For a CSS module, such as `import styles from './style.module.scss'`, it checks the classes read from it, such as `styles.title` or `styles[ 'title' ]`.
-   For a global stylesheet, such as `import './style.scss'`, it checks class names written as strings.

The rule follows class names in strings, template literals and calls to helpers such as `clsx`, including their object keys. It resolves nested Sass selectors, including `&` and `&__element`, and declarations inside `@media` and other at-rules. A class counts only when the selector styles the element itself: `.title` and `.card .title:hover` count for `title`, but `.title::before` and `.title h2` do not. Values that reset the property, such as `inherit` and `unset`, and values that only read a private custom property, such as `var(--_gcd-p-font-size, 13px)` in the global CSS defenses of `@wordpress/ui`, do not count, and the rule skips selectors with Sass interpolation, stylesheets it cannot read, and `.sass` files.

The rule does not report an element that is already the `render` prop of another component, as in `<Text render={ <h2 className={ styles.title } /> } />`.

The rule skips files in the `@wordpress/ui` package, found from the nearest `package.json`. That package builds `Text` and the primitives below it, and its tests pin fonts on purpose, for example to measure how text wraps.

## Rule details

Examples of **incorrect** code for this rule:

```scss
/* style.module.scss */
.banner {
	&__title {
		font-size: 24px;
		line-height: 40px;
	}
}
```

```jsx
import styles from './style.module.scss';

<h2 className={ styles.banner__title }>{ title }</h2>;
```

```jsx
<p style={ { fontSize: 13, lineHeight: '20px' } }>{ description }</p>
```

Examples of **correct** code for this rule:

```jsx
import { Text } from '@wordpress/ui';

<Text variant="heading-xl" render={ <h2 /> }>
	{ title }
</Text>;
```

```jsx
// Classes without typography, such as color or spacing, are not reported.
<p className={ styles.highlight }>{ description }</p>
```

## Options

### `stylesheets`

Stylesheets that are not imported from JavaScript but still apply to the file's elements, as paths relative to the linted file. Their classes are checked against class names written as strings. This suits projects that load stylesheets through a separate entry point, such as a component's `style.scss` next to its `index.js`.

```js
{
	'@wordpress/use-text-component': [
		'warn',
		{ stylesheets: [ 'style.scss', 'editor.scss' ] },
	],
}
```

## When not to use it

The `Text` variants follow the type scale. When a design needs a size or weight that no variant has, keep the custom CSS and disable the rule for that line, or bring the design to the closest variant.
