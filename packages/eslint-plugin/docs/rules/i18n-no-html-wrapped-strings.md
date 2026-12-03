# Disallow translatable strings wrapped in a single HTML element (i18n-no-html-wrapped-strings)

When a whole translatable string is wrapped in an HTML element, the element is not part of the text, and translators have to copy it into every translation without making a mistake. Move the element outside of the translatable string instead.

This rule reports translatable strings that consist of a single element without attributes, as written for `createInterpolateElement()`, such as `'<strong>Warning</strong>'`. It is similar to the `WordPress.WP.I18n.NoHtmlWrappedStrings` check of the WordPress Coding Standards for PHP, but it does not report elements with attributes, since their attributes may hold placeholders, a link target, or text that translators need to see.

The recommended configuration reports this rule as a warning, since it relies on heuristics.

## Rule details

Examples of **incorrect** code for this rule:

```js
__( '<strong>Warning</strong>' );
__( '<p>Text with <em>emphasis</em>.</p>' );
createInterpolateElement( __( '<a>Learn more</a>' ), {
	a: <ExternalLink href={ url } />,
} );
```

Examples of **correct** code for this rule:

```js
<strong>{ __( 'Warning' ) }</strong>;
__( '<strong>Note:</strong> This cannot be undone.' );
__( '<a href="https://wordpress.org/">WordPress</a>' );
__( '<abbr title="Coordinated Universal Time">UTC</abbr>' );
__( '<p class="notice">Text</p>' );
<ExternalLink href={ url }>{ __( 'Learn more' ) }</ExternalLink>;
```
