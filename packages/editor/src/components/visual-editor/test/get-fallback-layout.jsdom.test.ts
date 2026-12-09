import { describe, expect, it, vi } from 'vitest';
import { getFallbackLayout } from '../index';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

describe( 'getFallbackLayout', () => {
	it( 'exposes theme-supported alignments for patterns while keeping default layout', () => {
		expect(
			getFallbackLayout( {
				postType: 'wp_block',
				renderingMode: 'post-only',
				isDesignPostType: true,
				themeSupportsLayout: true,
				globalLayoutSettings: {
					contentSize: '645px',
					wideSize: '1340px',
				},
			} )
		).toEqual( {
			contentSize: '645px',
			wideSize: '1340px',
			type: 'default',
			alignments: [ 'none', 'wide', 'full', 'left', 'center', 'right' ],
		} );
	} );

	it( 'omits wide alignment for patterns when theme only defines contentSize', () => {
		expect(
			getFallbackLayout( {
				postType: 'wp_block',
				renderingMode: 'post-only',
				isDesignPostType: true,
				themeSupportsLayout: true,
				globalLayoutSettings: {
					contentSize: '1290px',
				},
			} )
		).toEqual( {
			contentSize: '1290px',
			type: 'default',
			alignments: [ 'none', 'full', 'left', 'center', 'right' ],
		} );
	} );

	it( 'returns default layout without explicit alignments for patterns when theme does not support layout', () => {
		expect(
			getFallbackLayout( {
				postType: 'wp_block',
				renderingMode: 'post-only',
				isDesignPostType: true,
				themeSupportsLayout: false,
			} )
		).toEqual( { type: 'default' } );
	} );

	it( 'keeps default layout without extra alignments for templates and template parts', () => {
		expect(
			getFallbackLayout( {
				postType: 'wp_template',
				renderingMode: 'post-only',
				isDesignPostType: true,
				themeSupportsLayout: true,
				globalLayoutSettings: {
					contentSize: '645px',
					wideSize: '1340px',
				},
			} )
		).toEqual( { type: 'default' } );

		expect(
			getFallbackLayout( {
				postType: 'wp_template_part',
				renderingMode: 'post-only',
				isDesignPostType: true,
				themeSupportsLayout: true,
				globalLayoutSettings: {
					contentSize: '645px',
					wideSize: '1340px',
				},
			} )
		).toEqual( { type: 'default' } );
	} );

	it( 'returns constrained layout for regular posts in post-only mode when theme supports layout', () => {
		expect(
			getFallbackLayout( {
				postType: 'post',
				renderingMode: 'post-only',
				isDesignPostType: false,
				themeSupportsLayout: true,
				globalLayoutSettings: {
					contentSize: '645px',
					wideSize: '1340px',
				},
			} )
		).toEqual( {
			contentSize: '645px',
			wideSize: '1340px',
			type: 'constrained',
		} );
	} );
} );
