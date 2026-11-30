# Disallow combining translatable strings with other text (i18n-no-concatenation)

A sentence built from several pieces, such as a translated string joined with a variable, punctuation, or another translated string, cannot be translated correctly: translators see each piece on its own, without context, and cannot change the order of the pieces or the punctuation between them. Use a single translatable string with placeholders instead, and insert values with `sprintf()`, or elements with `createInterpolateElement()`.

This rule reports translated strings that are:

- joined with other values using `+`;
- combined with text or other values in a template literal;
- rendered in JSX next to text, a value such as `{ count }`, another translated string, or an inline element such as `<a>` or `<strong>` that contains words.

A translated string also counts when it is chosen with a condition, as in `isNew ? __( 'Created' ) : __( 'Updated' )`, or wrapped in `sprintf()` or `createInterpolateElement()`.

To keep false positives rare, the rule does not report:

- whitespace, markup without text, such as `'<strong>' + __( 'Hello' ) + '</strong>'`, or a file extension, such as `__( 'export' ) + '.zip'`;
- in JSX, pieces separated by an element that is not inline, such as `<br />` or `<p>`;
- in JSX, text after a translated string that ends a sentence with `.`, `!`, `?`, or `…`;
- in JSX, expressions that may be elements rather than text: JSX, and variables or calls named like elements, such as `icon`, `children`, `BlockIcon` or `renderToolbar()`;
- in JSX, inline elements without letters or digits, such as `<span aria-hidden="true">·</span>` or the `*` that marks a required field;
- in JSX, two translated strings that are both rendered under a condition, as in `{ isEmpty && __( 'Empty' ) }{ ! isEmpty && __( 'Not empty' ) }`, which are usually alternatives.

## Options

- `inlineComponents`: names of components that render inline elements, such as links, in addition to inline HTML elements and `ExternalLink` from `@wordpress/components`. Text inside them reads as part of the sentence around them.

```js
'@wordpress/i18n-no-concatenation': [ 'error', { inlineComponents: [ 'Link' ] } ]
```

## Rule details

Examples of **incorrect** code for this rule:

```js
__( 'Hello' ) + ' ' + name;
`${ label } (${ __( 'Required' ) })`;
<p>
	{ __( 'Read the' ) } <a href={ url }>{ __( 'documentation' ) }</a>
</p>;
<p>{ __( 'Get started here' ) }.</p>;
<p>
	{ __( 'Total:' ) } { count }
</p>;
```

Examples of **correct** code for this rule:

```js
// translators: %s: Name of the user.
sprintf( __( 'Hello %s' ), name );
// translators: %s: Field label.
sprintf( __( '%s (Required)' ), label );
<p>
	{ createInterpolateElement( __( 'Read the <a>documentation</a>' ), {
		a: <a href={ url } />,
	} ) }
</p>;
<p>
	{ __( 'New to blocks?' ) }{ ' ' }
	<ExternalLink href={ url }>{ __( 'Learn more' ) }</ExternalLink>
</p>;
<Button>
	{ icon } { __( 'Save' ) }
</Button>;
```
