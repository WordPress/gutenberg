import { describe, expect, it } from 'vitest';
import { getSectionKey } from '../get-section-key';

describe( 'getSectionKey', () => {
	it( 'names a template part by its theme and slug', () => {
		expect(
			getSectionKey( 'core/template-part', {
				slug: 'header',
				theme: 'noteslab',
			} )
		).toBe( 'wp_template_part/noteslab//header' );
	} );

	it( 'falls back to the active theme for a part that omits its own', () => {
		expect(
			getSectionKey(
				'core/template-part',
				{ slug: 'footer' },
				'noteslab'
			)
		).toBe( 'wp_template_part/noteslab//footer' );
	} );

	it( 'names a synced pattern by its ID', () => {
		expect( getSectionKey( 'core/block', { ref: 1039 } ) ).toBe(
			'wp_block/1039'
		);
	} );

	it( 'names nothing else', () => {
		expect( getSectionKey( 'core/group', {} ) ).toBeUndefined();
		expect(
			getSectionKey( 'core/template-part', { slug: 'header' } )
		).toBeUndefined();
	} );
} );
