import { describe, it } from 'vitest';
import configureRuleTester from '../../test-utils/configure-rule-tester';
import rule from '../i18n-no-concatenation';

const RuleTester = configureRuleTester( { describe, it } );

const ruleTester = new RuleTester( {
	languageOptions: {
		ecmaVersion: 2020,
		parserOptions: {
			ecmaFeatures: {
				jsx: true,
			},
		},
	},
} );

ruleTester.run( 'i18n-no-concatenation', rule, {
	valid: [
		{
			code: `sprintf( __( 'Hello %s' ), name )`,
		},
		{
			code: `__( 'Hello ' + 'world' )`,
		},
		{
			code: `__( 'Hello' ) + ' '`,
		},
		{
			code: `'prefix-' + name`,
		},
		{
			code: '`${ __( "Hello" ) }`',
		},
		{
			code: 'css`color: ${ __( "red" ) }`',
		},
		{
			code: `<p>{ __( 'Hello world' ) }</p>`,
		},
		{
			code: `<p>
				{ __( 'Hello world' ) }
			</p>`,
		},
		{
			code: `<Button>{ icon }{ __( 'Save' ) }</Button>`,
		},
		{
			code: `<label>{ __( 'Name' ) } <span className="required" /></label>`,
		},
		{
			code: `<div>{ __( 'Title' ) }<p>{ __( 'Description' ) }</p></div>`,
		},
		{
			code: `'<strong>' + __( 'Hello' ) + '</strong>'`,
		},
		{
			code: '`<p>${ __( "Hello" ) }</p>`',
		},
		{
			code: `<p>{ __( 'First line' ) }<br />{ __( 'Second line' ) }</p>`,
		},
		{
			code: `<p>{ __( 'New to blocks?' ) } <ExternalLink href={ url }>{ __( 'Learn more' ) }</ExternalLink></p>`,
		},
		{
			code: `<p>{ _n( 'One block selected.', '%d blocks selected.', count ) } <a href={ url }>{ __( 'Clear' ) }</a></p>`,
		},
		{
			code: `<label>{ __( 'Name' ) } <span className="required">*</span></label>`,
		},
		{
			code: `<Button>{ icon } { __( 'Save' ) }</Button>`,
		},
		{
			code: `<Button><Icon icon={ plus } />{ __( 'Add' ) }</Button>`,
		},
		{
			code: `<div>{ isEmpty && __( 'Empty template part' ) }{ ! isEmpty && __( 'Empty pattern' ) }</div>`,
		},
		{
			code: `<p>{ __( 'Total' ) }{ ' ' }</p>`,
		},
		{
			code: `<p>{ __( 'Saved.' ) } { count + 1 }</p>`,
		},
		{
			// Variables and calls may hold elements, so they are not counted.
			code: `<p>{ __( 'Total:' ) } { count }</p>`,
		},
		{
			code: `<p>{ excerpt.trim() }{ createInterpolateElement( __( '… <a>Read more</a>' ), { a: <a href={ url } /> } ) }</p>`,
		},
		{
			code: `<p>{ __( 'هل أنت متأكد؟' ) } <a href={ url }>{ __( 'المزيد' ) }</a></p>`,
		},
		{
			code: `<p>{ __( 'They said "Done."' ) } <a href={ url }>{ __( 'Undo' ) }</a></p>`,
		},
		{
			code: `<p>{ __( 'Loading…' ) } <a href={ url }>{ __( 'Cancel' ) }</a></p>`,
		},
		{
			// Each piece passes on its own: 'Saved.' ends a sentence, and the
			// links are not combined with a translated string.
			code: `<p>{ __( 'Saved.' ) } <a href="a">{ __( 'Help' ) }</a> <a href="b">{ __( 'Docs' ) }</a></p>`,
		},
		{
			code: '`${ __( "patterns-export" ) }.zip`',
		},
		{
			code: `downloadBlob( __( 'patterns-export' ) + '.zip', blob )`,
		},
		{
			code: `<p>{ __( 'Hello' ) } <MyLink>{ __( 'world' ) }</MyLink></p>`,
		},
		{
			code: `<p>{ createInterpolateElement( __( 'Read <a>more</a>' ), { a: <a href={ url } /> } ) }</p>`,
		},
	],
	invalid: [
		{
			code: `__( 'Hello' ) + ' ' + __( 'world' )`,
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: `__( 'Hello' ) + name`,
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: `count + ' ' + _n( 'item', 'items', count )`,
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: `sprintf( __( 'Hello %s' ), name ) + '!'`,
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: '`${ __( "Hello" ) } ${ name }`',
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: '`${ __( "Total" ) }: 5`',
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: `<p>{ __( 'Read' ) } <a href={ url }>{ __( 'more' ) }</a></p>`,
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: `<p>{ __( 'Learn about' ) } <ExternalLink href={ url }>{ __( 'blocks' ) }</ExternalLink></p>`,
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: `<p>{ __( 'Name' ) }: { name }</p>`,
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: `<p>{ __( 'Get started here' ) }.</p>`,
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: `<a href="#top">« { __( 'Older Comments' ) }</a>`,
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: `<p>{ __( 'Hello.' ) }<br />{ __( 'Read' ) } <a href={ url }>{ __( 'more' ) }</a></p>`,
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: `<p>{ __( 'Read the' ) } <Link href={ url }>{ __( 'guide' ) }</Link></p>`,
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			// The report is on the combined string, not on 'Saved.'.
			code: `<p>{ __( 'Saved.' ) } { __( 'Read' ) } <a href="a">{ __( 'more' ) }</a></p>`,
			errors: [ { messageId: 'concatenated', column: 23 } ],
		},
		{
			code: `<p>{ __( 'Total:' ) } { count + 1 }</p>`,
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: `<p>{ __( 'Total' ) }{ ':' }</p>`,
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: `<p>{ __( 'File' ) }: <b>{ fileName }</b></p>`,
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: `<p>{ isNew ? __( 'Created' ) : __( 'Updated' ) }: { date }</p>`,
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: `<p>{ __( 'Hello' ) } <MyLink>{ __( 'world' ) }</MyLink></p>`,
			options: [ { inlineComponents: [ 'MyLink' ] } ],
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: `__( 'There was an error.' ) + error.message`,
			errors: [ { messageId: 'concatenated' } ],
		},
		{
			code: `<>{ __( 'Hello' ) } { __( 'world' ) }</>`,
			errors: [ { messageId: 'concatenated' } ],
		},
	],
} );
