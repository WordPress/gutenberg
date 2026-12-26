import { fileURLToPath } from 'node:url';
import { defineStylistic } from '@stylistic/stylelint-plugin';
import { stylisticRules } from './stylistic.js';

/** @type {import('stylelint').Config} */
export default {
	extends: [ './stylistic.js', './scss.js' ].map( ( m ) =>
		fileURLToPath( import.meta.resolve( m ) )
	),
	rules: {
		// Inherited `@stylistic/*` rules skip files parsed with `postcss-scss`, and
		// would report that once per file if their `scss/` copy were turned off.
		...defineStylistic( {
			rules: Object.fromEntries(
				Object.keys( stylisticRules ).map( ( name ) => [ name, null ] )
			),
		} ),
		// `./scss.js` parses CSS with `postcss-scss` too, so these check all files.
		...defineStylistic( {
			syntax: 'scss',
			rules: {
				...stylisticRules,
				'block-opening-brace-space-before': 'always',
				'block-closing-brace-newline-after': [
					'always',
					{
						ignoreAtRules: [ 'if', 'else' ],
					},
				],
				'at-rule-name-space-after': 'always',
			},
		} ),
	},
};
