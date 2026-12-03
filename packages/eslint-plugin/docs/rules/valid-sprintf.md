# Enforce valid sprintf usage (valid-sprintf)

[`sprintf`](https://github.com/WordPress/gutenberg/blob/HEAD/packages/i18n/README.md#api) must be called with a valid format string with at least one placeholder, and with a valid set of placeholder substitute values: one for each argument the placeholders read. A format string with more than one placeholder must use ordered placeholders, such as `%1$s` and `%2$s`, so translators can change their order. The singular and plural strings of `_n()` and `_nx()` must use the same placeholders, in any order.

A single array is read as the list of values, as in `sprintf( format, [ a, b ] )` or `sprintf( format, values )`. An array literal is counted. A single variable or property is not, since it may hold such an array; TypeScript checks it in typed code. Any other single value, such as a string or a call, counts as one value. The number of values is not checked when the format string uses named placeholders, such as `%(name)s`, or when values are spread, as in `sprintf( format, ...values )`.

## Rule details

Examples of **incorrect** code for this rule:

```js
sprintf();
sprintf( '%s' );
sprintf( 1, 'substitute' );
sprintf( [], 'substitute' );
sprintf( '%%', 'substitute' );
sprintf( __( '%%' ), 'substitute' );
sprintf( _n( '%s', '' ), 'substitute' );
sprintf( _n( '%s', '%s %s' ), 'substitute' );
sprintf( __( '%1$s and %2$s' ), 'substitute' );
sprintf( __( '%s' ), 'substitute', 'extra' );
sprintf( __( '%s of %s' ), 'first', 'second' );
sprintf( _n( '%s block', '%d blocks', count ), count );
```

Examples of **correct** code for this rule:

```js
sprintf( '%s', 'substitute' );
sprintf( __( '%s' ), 'substitute' );
sprintf( _x( '%s' ), 'substitute' );
sprintf( _n( '%s', '%s' ), 'substitute' );
sprintf( _nx( '%s', '%s' ), 'substitute' );
sprintf( __( '%1$s and %2$s' ), 'first', 'second' );
sprintf( __( '%1$s and %2$s' ), [ 'first', 'second' ] );
```
