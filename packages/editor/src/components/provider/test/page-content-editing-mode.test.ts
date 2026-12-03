/**
 * Regression for https://github.com/WordPress/gutenberg/issues/87651
 *
 * When a page is edited with the template shown, the Post Content wrapper
 * must not be selectable. Post Title and Featured Image stay selectable.
 * The unselectable mode must not cascade, or the page's own blocks could
 * not be edited.
 */
import { describe, expect, it } from 'vitest';
import { getPageContentEditingMode } from '../page-content-editing-mode';

describe( 'page content editing mode', () => {
	it( 'keeps the post content wrapper out of selection', () => {
		expect( getPageContentEditingMode( 'core/post-content' ) ).toBe(
			'unselectable'
		);
	} );

	it.each( [
		'core/post-title',
		'core/post-featured-image',
		'my-plugin/hero',
	] )( 'keeps %s selectable', ( name ) => {
		expect( getPageContentEditingMode( name ) ).toBe( 'contentOnly' );
	} );
} );
