import { describe, expect, it } from 'vitest';
import getRecordPathKey from '../get-record-path-key';

describe( 'getRecordPathKey', () => {
	it.each( [ 'wp_template', 'wp_template_part' ] )(
		'collapses the double slash in a %s key',
		( name ) => {
			expect(
				getRecordPathKey( 'postType', name, 'twentytwentyfive//404' )
			).toBe( 'twentytwentyfive/404' );
		}
	);

	it( 'keeps the theme subdirectory of a template key', () => {
		expect(
			getRecordPathKey(
				'postType',
				'wp_template',
				'themes/my-theme//404'
			)
		).toBe( 'themes/my-theme/404' );
	} );

	it( 'leaves keys of other entities alone', () => {
		expect( getRecordPathKey( 'postType', 'post', 'a//b' ) ).toBe( 'a//b' );
		expect( getRecordPathKey( 'root', 'plugin', 'a//b' ) ).toBe( 'a//b' );
	} );
} );
