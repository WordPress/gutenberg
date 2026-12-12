import type { Block } from '@wordpress/blocks';
import { describe, expect, it } from 'vitest';
import { getLatestHeadings } from '../hooks';

function heading( content: string, metadata?: Record< string, unknown > ) {
	return {
		name: 'core/heading',
		attributes: { content, level: 2, metadata },
		innerBlocks: [],
	} as unknown as Block;
}

function group( metadata: Record< string, unknown >, innerBlocks: Block[] ) {
	return {
		name: 'core/group',
		attributes: { metadata },
		innerBlocks,
	} as unknown as Block;
}

function getHeadingContents( blocks: Block[] ) {
	return getLatestHeadings( blocks, 'toc', undefined, {} ).map(
		( { content } ) => content
	);
}

describe( 'getLatestHeadings', () => {
	it( 'leaves out a heading hidden from the published content', () => {
		expect(
			getHeadingContents( [
				heading( 'Hidden section', { blockVisibility: false } ),
				heading( 'Public section' ),
			] )
		).toEqual( [ 'Public section' ] );
	} );

	it( 'leaves out a heading in a group hidden from the published content', () => {
		expect(
			getHeadingContents( [
				group( { blockVisibility: false }, [
					heading( 'Hidden section' ),
				] ),
				heading( 'Public section' ),
			] )
		).toEqual( [ 'Public section' ] );
	} );

	it( 'keeps a heading in a group hidden on some viewports', () => {
		expect(
			getHeadingContents( [
				group( { blockVisibility: { viewport: { mobile: false } } }, [
					heading( 'Kept section' ),
				] ),
			] )
		).toEqual( [ 'Kept section' ] );
	} );
} );
