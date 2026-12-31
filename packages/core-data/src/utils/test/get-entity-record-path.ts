import { describe, expect, it } from 'vitest';
import getEntityRecordPath from '../get-entity-record-path';

const config = ( kind: string, name: string, baseURL: string ) => ( {
	kind,
	name,
	baseURL,
} );

describe( 'getEntityRecordPath', () => {
	it.each( [
		[ 'wp_template', '/wp/v2/templates' ],
		[ 'wp_template_part', '/wp/v2/template-parts' ],
	] )( 'sends a %s key with a single slash', ( name, baseURL ) => {
		expect(
			getEntityRecordPath(
				config( 'postType', name, baseURL ),
				'twentytwentyfive//404'
			)
		).toBe( `${ baseURL }/twentytwentyfive/404` );
	} );

	it( 'keeps the theme subdirectory of a template key', () => {
		expect(
			getEntityRecordPath(
				config( 'postType', 'wp_template', '/wp/v2/templates' ),
				'themes/my-theme//404'
			)
		).toBe( '/wp/v2/templates/themes/my-theme/404' );
	} );

	it( 'leaves keys of other entities alone', () => {
		expect(
			getEntityRecordPath(
				config( 'root', 'plugin', '/wp/v2/plugins' ),
				'a//b'
			)
		).toBe( '/wp/v2/plugins/a//b' );
	} );
} );
