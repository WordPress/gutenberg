/* eslint-disable @wordpress/i18n-text-domain, @wordpress/i18n-translator-comments, @wordpress/i18n-plural-placeholder */

import { describe, expect, it, test } from 'vitest';
import { createHooks } from '@wordpress/hooks';
import { createI18n } from '..';
import type { I18nDomainMetadata, LocaleData } from '../types';

type AllowedTextDomain = 'test_domain' | 'test_domain2';

const strayaLocale: LocaleData = {
	hello: [ 'gday', '' ],
};

const frenchLocale: LocaleData = {
	hello: [ 'bonjour', '' ],
};

const localeData: LocaleData< AllowedTextDomain > = {
	'': {
		// Domain name.
		domain: 'test_domain',
		lang: 'fr',
		// Plural form function for language.
		plural_forms: 'nplurals=2; plural=(n != 1);',
	},

	hello: [ 'bonjour', '' ],

	'verb\u0004feed': [ 'nourrir', '' ],

	'hello %s': [ 'bonjour %s', '' ],

	'%d banana': [ '%d banane', '%d bananes' ],

	'fruit\u0004%d apple': [ '%d pomme', '%d pommes' ],
};

const additionalLocaleData: LocaleData< AllowedTextDomain > = {
	cheeseburger: [ 'hamburger au fromage', '' ],
	'%d cat': [ '%d chat', '%d chats' ],
};

const createTestLocale = () =>
	createI18n< AllowedTextDomain >( localeData, 'test_domain' );

describe( 'createI18n', () => {
	test( 'instantiated with locale data', () => {
		const straya = createI18n( strayaLocale );
		expect( straya.__( 'hello' ) ).toEqual( 'gday' );
	} );

	test( 'multiple instances maintain their own distinct locale data', () => {
		const straya = createI18n();
		const french = createI18n();

		straya.setLocaleData( strayaLocale );
		french.setLocaleData( frenchLocale );

		expect( straya.__( 'hello' ) ).toEqual( 'gday' );
		expect( french.__( 'hello' ) ).toEqual( 'bonjour' );
	} );

	describe( '__', () => {
		it( 'use the translation', () => {
			const locale = createTestLocale();
			expect( locale.__( 'hello', 'test_domain' ) ).toBe( 'bonjour' );
		} );
	} );

	describe( '_x', () => {
		it( 'use the translation with context', () => {
			const locale = createTestLocale();
			expect( locale._x( 'feed', 'verb', 'test_domain' ) ).toBe(
				'nourrir'
			);
		} );
	} );

	describe( '_n', () => {
		it( 'use the plural form', () => {
			const locale = createTestLocale();
			expect(
				locale._n( '%d banana', '%d bananas', 3, 'test_domain' )
			).toBe( '%d bananes' );
		} );

		it( 'use the singular form', () => {
			const locale = createTestLocale();
			expect(
				locale._n( '%d banana', '%d bananas', 1, 'test_domain' )
			).toBe( '%d banane' );
		} );
	} );

	describe( '_nx', () => {
		it( 'use the plural form', () => {
			const locale = createTestLocale();
			expect(
				locale._nx( '%d apple', '%d apples', 3, 'fruit', 'test_domain' )
			).toBe( '%d pommes' );
		} );

		it( 'use the singular form', () => {
			const locale = createTestLocale();
			expect(
				locale._nx( '%d apple', '%d apples', 1, 'fruit', 'test_domain' )
			).toBe( '%d pomme' );
		} );
	} );

	describe( 'isRTL', () => {
		const ARLocaleData: LocaleData = {
			'': {
				plural_forms:
					'nplurals=6; plural=n==0 ? 0 : n==1 ? 1 : n==2 ? 2 : n%100>=3 && n%100<=10 ? 3 : n%100>=11 && n%100<=99 ? 4 : 5;',
				lang: 'ar',
			},
			'text direction\u0004ltr': [ 'rtl', '' ],
			Back: [ 'رجوع', '' ],
		};

		it( 'is false for non-rtl', () => {
			const locale = createI18n();
			expect( locale.isRTL() ).toBe( false );
		} );

		it( 'is true for rtl', () => {
			const locale = createI18n( ARLocaleData );
			expect( locale.isRTL() ).toBe( true );
		} );
	} );

	describe( 'setLocaleData', () => {
		const createTestLocaleWithAdditionalData = () => {
			const locale = createI18n< 'test_domain' | 'test_domain2' >(
				localeData,
				'test_domain'
			);
			locale.setLocaleData( additionalLocaleData, 'test_domain' );
			return locale;
		};

		it( 'supports omitted plural forms expression', () => {
			const locale = createTestLocaleWithAdditionalData();
			locale.setLocaleData(
				{
					'': {
						domain: 'test_domain2',
						lang: 'fr',
					},

					'%d banana': [ '%d banane', '%d bananes' ],
				},
				'test_domain2'
			);

			expect(
				locale._n( '%d banana', '%d bananes', 2, 'test_domain2' )
			).toBe( '%d bananes' );
		} );

		it( 'overwrites domain configuration', () => {
			const locale = createTestLocaleWithAdditionalData();
			const domain = 'test_domain';
			const domainConfiguration = {
				additionalData: 'This is setLocaleData',
			};
			locale.setLocaleData(
				{
					'': domainConfiguration,
				},
				domain
			);

			const domainMeta = locale.getLocaleData( domain )[ '' ];
			expect(
				typeof domainMeta === 'object' && ! Array.isArray( domainMeta )
					? domainMeta.domain
					: undefined
			).toBeUndefined();
			expect(
				typeof domainMeta === 'object' && ! Array.isArray( domainMeta )
					? domainMeta.lang
					: undefined
			).toBeUndefined();
			expect(
				typeof domainMeta === 'object' && ! Array.isArray( domainMeta )
					? domainMeta.additionalData
					: undefined
			).toBe( domainConfiguration.additionalData );
		} );

		describe( '__', () => {
			it( 'existing translation still available', () => {
				const locale = createTestLocaleWithAdditionalData();
				expect( locale.__( 'hello', 'test_domain' ) ).toBe( 'bonjour' );
			} );

			it( 'new translation available.', () => {
				const locale = createTestLocaleWithAdditionalData();
				expect( locale.__( 'cheeseburger', 'test_domain' ) ).toBe(
					'hamburger au fromage'
				);
			} );
		} );

		describe( '_n', () => {
			it( 'existing plural form still works', () => {
				const locale = createTestLocaleWithAdditionalData();
				expect(
					locale._n( '%d banana', '%d bananas', 3, 'test_domain' )
				).toBe( '%d bananes' );
			} );

			it( 'new singular form was added', () => {
				const locale = createTestLocaleWithAdditionalData();
				expect(
					locale._n( '%d cat', '%d cats', 1, 'test_domain' )
				).toBe( '%d chat' );
			} );

			it( 'new plural form was added', () => {
				const locale = createTestLocaleWithAdditionalData();
				expect(
					locale._n( '%d cat', '%d cats', 3, 'test_domain' )
				).toBe( '%d chats' );
			} );
		} );
	} );

	describe( 'addLocaleData', () => {
		const createTestLocaleWithAdditionalData = () => {
			const locale = createI18n< 'test_domain' | 'test_domain2' >(
				localeData,
				'test_domain'
			);
			locale.addLocaleData( additionalLocaleData, 'test_domain' );
			return locale;
		};

		it( 'supports omitted plural forms expression', () => {
			const locale = createTestLocaleWithAdditionalData();
			locale.addLocaleData(
				{
					'': {
						domain: 'test_domain2',
						lang: 'fr',
					},

					'%d banana': [ '%d banane', '%d bananes' ],
				},
				'test_domain2'
			);
			expect(
				locale._n( '%d banana', '%d bananes', 2, 'test_domain2' )
			).toBe( '%d bananes' );
		} );

		it( 'merges domain configuration', () => {
			const locale = createTestLocaleWithAdditionalData();
			const domain = 'test_domain';
			const domainConfiguration = {
				additionalData: 'This is addLocaleData',
			};
			locale.addLocaleData(
				{
					'': domainConfiguration,
				},
				domain
			);

			expect(
				(
					locale.getLocaleData( domain )[
						''
					] as I18nDomainMetadata< 'test_domain' >
				 ).domain
			).toBe( domain );
			expect(
				(
					locale.getLocaleData( domain )[
						''
					] as I18nDomainMetadata< 'test_domain' >
				 ).lang
			).toBe( 'fr' );
			expect(
				(
					locale.getLocaleData( domain )[
						''
					] as I18nDomainMetadata< 'test_domain' >
				 ).additionalData
			).toBe( domainConfiguration.additionalData );
		} );

		describe( '__', () => {
			it( 'existing translation still available', () => {
				const locale = createTestLocaleWithAdditionalData();
				expect( locale.__( 'hello', 'test_domain' ) ).toBe( 'bonjour' );
			} );

			it( 'new translation available.', () => {
				const locale = createTestLocaleWithAdditionalData();
				expect( locale.__( 'cheeseburger', 'test_domain' ) ).toBe(
					'hamburger au fromage'
				);
			} );
		} );

		describe( '_n', () => {
			it( 'existing plural form still works', () => {
				const locale = createTestLocaleWithAdditionalData();
				expect(
					locale._n( '%d banana', '%d bananas', 3, 'test_domain' )
				).toBe( '%d bananes' );
			} );

			it( 'new singular form was added', () => {
				const locale = createTestLocaleWithAdditionalData();
				expect(
					locale._n( '%d cat', '%d cats', 1, 'test_domain' )
				).toBe( '%d chat' );
			} );

			it( 'new plural form was added', () => {
				const locale = createTestLocaleWithAdditionalData();
				expect(
					locale._n( '%d cat', '%d cats', 3, 'test_domain' )
				).toBe( '%d chats' );
			} );
		} );
	} );

	describe( 'resetLocaleData', () => {
		it( 'reset the locale data', () => {
			const locale = createTestLocale();
			expect( locale.__( 'hello', 'test_domain' ) ).toBe( 'bonjour' );

			locale.resetLocaleData();
			expect( locale.__( 'hello', 'test_domain' ) ).toBe( 'hello' );
		} );

		it( 'reset the current locale data and set new locale data for the specified domain', () => {
			const locale = createTestLocale();
			expect( locale.__( 'hello', 'test_domain' ) ).toBe( 'bonjour' );

			locale.resetLocaleData( additionalLocaleData );
			expect( locale.__( 'cheeseburger' ) ).toBe(
				'hamburger au fromage'
			);

			locale.resetLocaleData( additionalLocaleData, 'test_domain2' );
			expect( locale.__( '%d cat', 'test_domain2' ) ).toBe( '%d chat' );
		} );

		it( 'reset the plural forms function cache', () => {
			const locale = createI18n( {}, 'test_domain' );

			// Call `_n` to get the plural forms function cached.
			locale._n( 'singular', 'plural', 1, 'test_domain' );

			// Reset the locale data and provide custom plural forms function.
			locale.resetLocaleData(
				{
					'': {
						domain: 'test_domain',
						lang: 'aa',
						plural_forms:
							'nplurals=3; plural=n==1 ? 0 : n==2 ? 1 : 2;',
					},
					singular: [
						'translated',
						'translated_plural_1',
						'translated_plural_2',
					],
				},
				'test_domain'
			);

			expect( locale._n( 'singular', 'plural', 1, 'test_domain' ) ).toBe(
				'translated'
			);
			expect( locale._n( 'singular', 'plural', 2, 'test_domain' ) ).toBe(
				'translated_plural_1'
			);
			expect( locale._n( 'singular', 'plural', 3, 'test_domain' ) ).toBe(
				'translated_plural_2'
			);

			// Reset the locale data and fallback to the default plural forms function.
			locale.resetLocaleData(
				{
					singular: [
						'translated',
						'translated_plural_1',
						'translated_plural_2',
					],
				},
				'test_domain'
			);

			expect( locale._n( 'singular', 'plural', 1, 'test_domain' ) ).toBe(
				'translated'
			);
			expect( locale._n( 'singular', 'plural', 2, 'test_domain' ) ).toBe(
				'translated_plural_1'
			);
			expect( locale._n( 'singular', 'plural', 3, 'test_domain' ) ).toBe(
				'translated_plural_1'
			);
		} );
	} );

	describe( 'numberFormatI18n', () => {
		test( 'formats numbers with default English locale', () => {
			const locale = createI18n();
			expect( locale.numberFormatI18n( 1000 ) ).toBe( '1,000' );
			expect( locale.numberFormatI18n( 1234567 ) ).toBe( '1,234,567' );
			expect( locale.numberFormatI18n( 42 ) ).toBe( '42' );
			expect( locale.numberFormatI18n( 0 ) ).toBe( '0' );
		} );

		test( 'formats numbers with specified decimal places', () => {
			const locale = createI18n();
			expect( locale.numberFormatI18n( 1234.5678, 2 ) ).toBe(
				'1,234.57'
			);
			expect( locale.numberFormatI18n( 42.1, 2 ) ).toBe( '42.10' );
			expect( locale.numberFormatI18n( 1000, 3 ) ).toBe( '1,000.000' );
			expect( locale.numberFormatI18n( 1234.9876, 0 ) ).toBe( '1,235' );
		} );

		test( 'handles negative numbers', () => {
			const locale = createI18n();
			expect( locale.numberFormatI18n( -1000 ) ).toBe( '-1,000' );
			expect( locale.numberFormatI18n( -42.5, 1 ) ).toBe( '-42.5' );
			expect( locale.numberFormatI18n( -1234.567, 2 ) ).toBe(
				'-1,234.57'
			);
		} );

		test( 'handles special number values', () => {
			const locale = createI18n();
			expect( locale.numberFormatI18n( Infinity ) ).toBe( '∞' );
			expect( locale.numberFormatI18n( -Infinity ) ).toBe( '-∞' );
			expect( locale.numberFormatI18n( NaN ) ).toBe( 'NaN' );
		} );

		test( 'clamps decimal places to valid range', () => {
			const locale = createI18n();
			// Negative decimals should be clamped to 0
			expect( locale.numberFormatI18n( 1234.5678, -1 ) ).toBe( '1,235' );
			// Very large decimals should be clamped to 20
			expect( locale.numberFormatI18n( 1234.5, 25 ) ).toBe(
				'1,234.50000000000000000000'
			);
		} );

		test( 'uses locale from locale data when available', () => {
			const localeWithFrench: LocaleData = {
				'': {
					lang: 'fr_FR',
					plural_forms: 'nplurals=2; plural=(n != 1);',
				},
			};
			const locale = createI18n( localeWithFrench );
			const result = locale.numberFormatI18n( 1234.56, 2 );
			// French uses space as thousands separator and comma as decimal
			expect( result ).toBe( '1\u202f234,56' );
		} );

		test( 'uses locale from locale data with German formatting', () => {
			const localeWithGerman: LocaleData = {
				'': {
					lang: 'de_DE',
					plural_forms: 'nplurals=2; plural=(n != 1);',
				},
			};
			const locale = createI18n( localeWithGerman );
			const result = locale.numberFormatI18n( 1234.56, 2 );
			// German uses period as thousands separator and comma as decimal
			expect( result ).toBe( '1.234,56' );
		} );

		test( 'falls back to en-US for invalid locale', () => {
			const localeWithInvalid: LocaleData = {
				'': {
					lang: 'invalid_locale',
					plural_forms: 'nplurals=2; plural=(n != 1);',
				},
			};
			const locale = createI18n( localeWithInvalid );
			const result = locale.numberFormatI18n( 1234.56, 2 );
			expect( result ).toBe( '1,234.56' );
		} );

		test( 'handles locale data without lang property', () => {
			const localeWithoutLang: LocaleData = {
				'': {
					plural_forms: 'nplurals=2; plural=(n != 1);',
				},
			};
			const locale = createI18n( localeWithoutLang );
			const result = locale.numberFormatI18n( 1234.56, 2 );
			// Should default to en_US formatting
			expect( result ).toBe( '1,234.56' );
		} );

		test( 'handles very large numbers', () => {
			const locale = createI18n();
			expect( locale.numberFormatI18n( 1000000000 ) ).toBe(
				'1,000,000,000'
			);
			expect( locale.numberFormatI18n( 123456789012345, 2 ) ).toBe(
				'123,456,789,012,345.00'
			);
		} );

		test( 'handles very small numbers', () => {
			const locale = createI18n();
			expect( locale.numberFormatI18n( 0.001, 3 ) ).toBe( '0.001' );
			expect( locale.numberFormatI18n( 0.00000001, 8 ) ).toBe(
				'0.00000001'
			);
		} );

		test( 'works with different domain configurations', () => {
			const testDomainData: LocaleData< 'test_domain' > = {
				'': {
					domain: 'test_domain',
					lang: 'es_ES',
					plural_forms: 'nplurals=2; plural=(n != 1);',
				},
			};
			const locale = createI18n( testDomainData, 'test_domain' );
			const result = locale.numberFormatI18n( 1234.56, 2, 'test_domain' );
			expect( result ).toBe( '1234,56' );
		} );

		test( 'uses correct domain when specified', () => {
			const locale = createI18n();
			// Set German locale for custom domain
			locale.setLocaleData(
				{
					'': {
						lang: 'de_DE',
						plural_forms: 'nplurals=2; plural=(n != 1);',
					},
				},
				'german_domain'
			);

			// Set French locale for another domain
			locale.setLocaleData(
				{
					'': {
						lang: 'fr_FR',
						plural_forms: 'nplurals=2; plural=(n != 1);',
					},
				},
				'french_domain'
			);

			const germanResult = locale.numberFormatI18n(
				1234.56,
				2,
				'german_domain'
			);
			const frenchResult = locale.numberFormatI18n(
				1234.56,
				2,
				'french_domain'
			);
			const defaultResult = locale.numberFormatI18n( 1234.56, 2 );

			expect( germanResult ).toBe( '1.234,56' );
			expect( frenchResult ).toBe( '1\u202f234,56' );
			expect( defaultResult ).toBe( '1,234.56' ); // Default en_US
		} );

		test( 'falls back to default domain when domain not found', () => {
			const localeWithDefault: LocaleData = {
				'': {
					lang: 'fr_FR',
					plural_forms: 'nplurals=2; plural=(n != 1);',
				},
			};
			const locale = createI18n( localeWithDefault );
			// Request a domain that doesn't exist
			const result = locale.numberFormatI18n(
				1234.56,
				2,
				'nonexistent_domain' as any
			);
			// Should fall back to en_US since the domain doesn't exist
			expect( result ).toBe( '1,234.56' );
		} );

		test( 'domain parameter is optional and defaults to default domain', () => {
			const localeWithFrench: LocaleData = {
				'': {
					lang: 'fr_FR',
					plural_forms: 'nplurals=2; plural=(n != 1);',
				},
			};
			const locale = createI18n( localeWithFrench );

			// Both calls should produce the same result
			const resultWithoutDomain = locale.numberFormatI18n( 1234.56, 2 );
			const resultWithDefaultDomain = locale.numberFormatI18n(
				1234.56,
				2,
				'default'
			);

			expect( resultWithoutDomain ).toBe( '1\u202f234,56' );
			expect( resultWithDefaultDomain ).toBe( '1\u202f234,56' );
			expect( resultWithoutDomain ).toBe( resultWithDefaultDomain );
		} );
	} );
} );

describe( 'i18n filters', () => {
	function createHooksWithI18nFilters() {
		const hooks = createHooks();
		hooks.addFilter(
			'i18n.gettext',
			'test',
			( translation ) => translation + '/i18n.gettext'
		);
		hooks.addFilter(
			'i18n.gettext_default',
			'test',
			( translation ) => translation + '/i18n.gettext_default'
		);
		hooks.addFilter(
			'i18n.gettext_domain',
			'test',
			( translation ) => translation + '/i18n.gettext_domain'
		);

		hooks.addFilter(
			'i18n.ngettext',
			'test',
			( translation ) => translation + '/i18n.ngettext'
		);
		hooks.addFilter(
			'i18n.ngettext_default',
			'test',
			( translation ) => translation + '/i18n.ngettext_default'
		);
		hooks.addFilter(
			'i18n.ngettext_domain',
			'test',
			( translation ) => translation + '/i18n.ngettext_domain'
		);

		hooks.addFilter(
			'i18n.gettext_with_context',
			'test',
			( translation, text, context ) =>
				translation + `/i18n.gettext_with_${ context }`
		);
		hooks.addFilter(
			'i18n.gettext_with_context_default',
			'test',
			( translation, text, context ) =>
				translation + `/i18n.gettext_with_${ context }_default`
		);
		hooks.addFilter(
			'i18n.gettext_with_context_domain',
			'test',
			( translation, text, context ) =>
				translation + `/i18n.gettext_with_${ context }_domain`
		);

		hooks.addFilter(
			'i18n.ngettext_with_context',
			'test',
			( translation, single, plural, number, context ) =>
				translation + `/i18n.ngettext_with_${ context }`
		);
		hooks.addFilter(
			'i18n.ngettext_with_context_default',
			'test',
			( translation, single, plural, number, context ) =>
				translation + `/i18n.ngettext_with_${ context }_default`
		);
		hooks.addFilter(
			'i18n.ngettext_with_context_domain',
			'test',
			( translation, single, plural, number, context ) =>
				translation + `/i18n.ngettext_with_${ context }_domain`
		);
		hooks.addFilter(
			'i18n.has_translation',
			'test',
			( hasTranslation, single, context, domain ) => {
				if (
					single === 'Always' &&
					! context &&
					( domain ?? 'default' ) === 'default'
				) {
					return true;
				}

				return hasTranslation;
			}
		);
		return hooks;
	}

	test( '__() calls filters', () => {
		const hooks = createHooksWithI18nFilters();
		const i18n = createI18n( undefined, undefined, hooks );

		expect( i18n.__( 'hello' ) ).toEqual(
			'hello/i18n.gettext/i18n.gettext_default'
		);
		expect( i18n.__( 'hello', 'domain' ) ).toEqual(
			'hello/i18n.gettext/i18n.gettext_domain'
		);
	} );

	test( '_x() calls filters', () => {
		const hooks = createHooksWithI18nFilters();
		const i18n = createI18n( undefined, undefined, hooks );

		expect( i18n._x( 'hello', 'ctx' ) ).toEqual(
			'hello/i18n.gettext_with_ctx/i18n.gettext_with_ctx_default'
		);
		expect( i18n._x( 'hello', 'ctx', 'domain' ) ).toEqual(
			'hello/i18n.gettext_with_ctx/i18n.gettext_with_ctx_domain'
		);
	} );

	test( '_n() calls filters', () => {
		const hooks = createHooksWithI18nFilters();
		const i18n = createI18n( undefined, undefined, hooks );

		expect( i18n._n( 'hello', 'hellos', 1 ) ).toEqual(
			'hello/i18n.ngettext/i18n.ngettext_default'
		);
		expect( i18n._n( 'hello', 'hellos', 1, 'domain' ) ).toEqual(
			'hello/i18n.ngettext/i18n.ngettext_domain'
		);
		expect( i18n._n( 'hello', 'hellos', 2 ) ).toEqual(
			'hellos/i18n.ngettext/i18n.ngettext_default'
		);
		expect( i18n._n( 'hello', 'hellos', 2, 'domain' ) ).toEqual(
			'hellos/i18n.ngettext/i18n.ngettext_domain'
		);
	} );

	test( '_nx() calls filters', () => {
		const hooks = createHooksWithI18nFilters();
		const i18n = createI18n( undefined, undefined, hooks );

		expect( i18n._nx( 'hello', 'hellos', 1, 'ctx' ) ).toEqual(
			'hello/i18n.ngettext_with_ctx/i18n.ngettext_with_ctx_default'
		);
		expect( i18n._nx( 'hello', 'hellos', 1, 'ctx', 'domain' ) ).toEqual(
			'hello/i18n.ngettext_with_ctx/i18n.ngettext_with_ctx_domain'
		);
		expect( i18n._nx( 'hello', 'hellos', 2, 'ctx' ) ).toEqual(
			'hellos/i18n.ngettext_with_ctx/i18n.ngettext_with_ctx_default'
		);
		expect( i18n._nx( 'hello', 'hellos', 2, 'ctx', 'domain' ) ).toEqual(
			'hellos/i18n.ngettext_with_ctx/i18n.ngettext_with_ctx_domain'
		);
	} );

	test( 'hasTranslation() calls filters', () => {
		const hooks = createHooksWithI18nFilters();
		const { hasTranslation } = createI18n( frenchLocale, undefined, hooks );

		expect( hasTranslation( 'hello' ) ).toBe( true );
		expect( hasTranslation( 'hello', 'not a greeting' ) ).toBe( false );
		expect( hasTranslation( 'Always' ) ).toBe( true );
		expect( hasTranslation( 'Always', 'other context' ) ).toBe( false );
		expect( hasTranslation( 'Always', undefined, 'domain' ) ).toBe( false );
	} );
} );

/* eslint-enable @wordpress/i18n-text-domain, @wordpress/i18n-translator-comments, @wordpress/i18n-plural-placeholder */
