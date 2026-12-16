import path from 'path';
import { describe, it } from 'vitest';
import configureRuleTester from '../../test-utils/configure-rule-tester';
import rule from '../use-text-component';

const RuleTester = configureRuleTester( { describe, it } );

const ruleTester = new RuleTester( {
	languageOptions: {
		sourceType: 'module',
		ecmaVersion: 2022,
		parserOptions: {
			ecmaFeatures: { jsx: true },
		},
	},
} );

// The linted file does not need to exist: the rule only reads the
// stylesheets next to it.
const filename = path.join(
	import.meta.dirname,
	'fixtures',
	'use-text-component',
	'component.js'
);

const moduleImport = "import styles from './banner.module.scss';\n";

ruleTester.run( 'use-text-component', rule, {
	valid: [
		{
			// No typography in the class.
			code: `${ moduleImport }<p className={ styles[ 'color-only' ] } />`,
			filename,
		},
		{
			// A reset to `inherit` is not a typographic style.
			code: `${ moduleImport }<p className={ styles.reset } />`,
			filename,
		},
		{
			// The typography is on a pseudo-element, not on the element.
			code: `${ moduleImport }<p className={ styles.icon } />`,
			filename,
		},
		{
			// `.nested-subject` is an ancestor here: the rule styles `h2`.
			code: `${ moduleImport }<div className={ styles[ 'nested-subject' ] }><h2 /></div>`,
			filename,
		},
		{
			// Selectors with Sass interpolation cannot be resolved.
			code: `${ moduleImport }<h2 className="-title" />`,
			filename,
		},
		{
			// Private custom properties bridge a style set elsewhere.
			code: `${ moduleImport }<p className={ styles.defense } />`,
			filename,
		},
		{
			// Other elements are not checked.
			code: `${ moduleImport }<span className={ styles.banner__title } />`,
			filename,
		},
		{
			// `Text` already renders the element.
			code: `${ moduleImport }<Text variant="heading-xl" render={ <h2 className={ styles.banner__title } /> } />`,
			filename,
		},
		{
			// Class names from a CSS module do not match global class names.
			code: `${ moduleImport }<h2 className="lead" />`,
			filename,
		},
		{
			// Global stylesheets apply only when the file imports them or the
			// `stylesheets` option names them.
			code: `<h2 className="jp-highlight-banner__title" />`,
			filename,
		},
		{
			// A condition is not a class name.
			code: `import './style.scss';\nconst jp = true;\n<h2 className={ clsx( jp && 'jp-highlight-banner__body' ) } />`,
			filename,
		},
		{
			// A stylesheet that does not exist is ignored.
			code: `import styles from './missing.module.scss';\n<h2 className={ styles.title } />`,
			filename,
		},
		{
			code: `<p style={ { color: 'red', fontSize: 'inherit' } } />`,
			filename,
		},
		{
			code: `<p style={ styles } />`,
			filename,
		},
		{
			// `@wordpress/ui` builds `Text`, so its own source is skipped.
			code: `<p style={ { font: '16px/1.5 Arial' } } />`,
			filename: path.join(
				import.meta.dirname,
				'../../../ui/src/link/test/example.tsx'
			),
		},
	],
	invalid: [
		{
			// Nested `&__title` resolves to `.banner__title`.
			code: `${ moduleImport }<h2 className={ styles.banner__title } />`,
			filename,
			errors: [
				{
					messageId: 'stylesheetTypography',
					data: {
						element: 'h2',
						className: 'banner__title',
						properties: '`font-size`, `line-height`, `font-weight`',
						stylesheet: 'banner.module.scss',
					},
				},
			],
		},
		{
			// Declarations inside `@media` and descendant selectors count.
			code: `${ moduleImport }<div className={ styles.banner }><p className={ styles.description } /></div>`,
			filename,
			errors: [
				{
					messageId: 'stylesheetTypography',
					data: {
						element: 'p',
						className: 'description',
						properties: '`font-size`',
						stylesheet: 'banner.module.scss',
					},
				},
			],
		},
		{
			// Design tokens are still custom typography.
			code: `${ moduleImport }<h2 className={ styles[ 'token-title' ] } />`,
			filename,
			errors: [ { messageId: 'stylesheetTypography' } ],
		},
		{
			// Typography mixins from `@wordpress/base-styles`.
			code: `${ moduleImport }<p className={ clsx( styles[ 'color-only' ], isLarge && styles.lead ) } />`,
			filename,
			errors: [
				{
					messageId: 'stylesheetTypography',
					data: {
						element: 'p',
						className: 'lead',
						properties: '`@include mixins.body-large()`',
						stylesheet: 'banner.module.scss',
					},
				},
			],
		},
		{
			code: `import * as styles from './banner.module.scss';\n<h3 className={ \`\${ styles.banner__title } extra\` } />`,
			filename,
			errors: [ { messageId: 'stylesheetTypography' } ],
		},
		{
			// A global stylesheet imported from the file, with a selector list.
			code: `import './style.scss';\n<h2 className="jp-highlight-banner__heading" />`,
			filename,
			errors: [
				{
					messageId: 'stylesheetTypography',
					data: {
						element: 'h2',
						className: 'jp-highlight-banner__heading',
						properties: '`font-size`',
						stylesheet: 'style.scss',
					},
				},
			],
		},
		{
			code: `import './style.scss';\n<h1 className={ clsx( 'jp-highlight-banner__title', { 'is-active': isActive } ) } />`,
			filename,
			errors: [ { messageId: 'stylesheetTypography' } ],
		},
		{
			code: `import './plain.css';\n<h4 className={ isOpen ? 'plain-title' : undefined } />`,
			filename,
			errors: [ { messageId: 'stylesheetTypography' } ],
		},
		{
			// Stylesheets named in the `stylesheets` option.
			code: `<p className="my-block__caption" />`,
			filename,
			options: [ { stylesheets: [ 'style.scss', 'editor.scss' ] } ],
			errors: [
				{
					messageId: 'stylesheetTypography',
					data: {
						element: 'p',
						className: 'my-block__caption',
						properties: '`line-height`',
						stylesheet: 'editor.scss',
					},
				},
			],
		},
		{
			code: `<h5 style={ { fontSize: 13, lineHeight: '20px', color: 'red' } } />`,
			filename,
			errors: [
				{
					messageId: 'inlineTypography',
					data: {
						element: 'h5',
						properties: '`font-size`, `line-height`',
					},
				},
			],
		},
		{
			// Imports after the component still count.
			code: `const Title = () => <h6 className={ styles.banner__title } />;\n${ moduleImport }`,
			filename,
			errors: [ { messageId: 'stylesheetTypography' } ],
		},
	],
} );
