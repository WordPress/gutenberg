import { describe, it } from 'vitest';
import configureRuleTester from '../../test-utils/configure-rule-tester';
import rule from '../i18n-no-placeholders-only';

const RuleTester = configureRuleTester( { describe, it } );

const ruleTester = new RuleTester( {
	languageOptions: {
		ecmaVersion: 6,
	},
} );

ruleTester.run( 'i18n-no-placeholders-only', rule, {
	valid: [
		{
			// A non-string argument must not crash the rule.
			code: `__( 1 )`,
		},
		{
			code: `__( '%%%s' )`,
		},
		{
			code: `__( '% %' )`,
		},
		{
			code: `__( 'Hello %s' )`,
		},
		{
			code: `i18n.__( 'Hello %s' )`,
		},
		{
			code: `__( '%d%%' )`,
		},
	],
	invalid: [
		{
			code: `__( '%1$s%2$d' )`,
			errors: [ { messageId: 'noPlaceholdersOnly' } ],
		},
		{
			code: `__( '%s' )`,
			errors: [ { messageId: 'noPlaceholdersOnly' } ],
		},
		{
			code: `__( '%s%s' )`,
			errors: [ { messageId: 'noPlaceholdersOnly' } ],
		},
		{
			code: `_x( '%1$s' )`,
			errors: [ { messageId: 'noPlaceholdersOnly' } ],
		},
		{
			code: `_n( '%s', '%s', number)`,
			errors: [
				{ messageId: 'noPlaceholdersOnly' },
				{ messageId: 'noPlaceholdersOnly' },
			],
		},
	],
} );
