import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	createBlock,
	registerBlockType,
	switchToBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import { metadata as listMetadata, settings as listSettings } from '../index';
import listItemMetadata from '../../list-item/block.json';
import paragraphMetadata from '../../paragraph/block.json';
import headingMetadata from '../../heading/block.json';

describe( 'List transforms', () => {
	beforeAll( () => {
		registerBlockType(
			listMetadata as unknown as BlockConfiguration,
			listSettings as unknown as Partial< BlockConfiguration >
		);
		registerBlockType( listItemMetadata as unknown as BlockConfiguration, {
			edit: () => null,
		} );
		registerBlockType( paragraphMetadata as unknown as BlockConfiguration, {
			edit: () => null,
		} );
		registerBlockType( headingMetadata as unknown as BlockConfiguration, {
			edit: () => null,
		} );
	} );

	afterAll( () => {
		unregisterBlockType( listMetadata.name );
		unregisterBlockType( listItemMetadata.name );
		unregisterBlockType( paragraphMetadata.name );
		unregisterBlockType( headingMetadata.name );
	} );

	it( 'keeps the anchor of a Paragraph turned into a List', () => {
		const paragraph = createBlock( 'core/paragraph', {
			content: 'One',
			anchor: 'my-anchor',
		} );

		const [ list ] = switchToBlockType( paragraph, 'core/list' )!;

		expect( list.attributes.anchor ).toBe( 'my-anchor' );
	} );

	it( 'keeps the anchor of a Heading turned into a List', () => {
		const heading = createBlock( 'core/heading', {
			content: 'One',
			anchor: 'my-anchor',
		} );

		const [ list ] = switchToBlockType( heading, 'core/list' )!;

		expect( list.attributes.anchor ).toBe( 'my-anchor' );
	} );

	it( 'keeps the anchor of the first block when several blocks are turned into a List', () => {
		const paragraphs = [
			createBlock( 'core/paragraph', {
				content: 'One',
				anchor: 'first-anchor',
			} ),
			createBlock( 'core/paragraph', {
				content: 'Two',
				anchor: 'second-anchor',
			} ),
		];

		const [ list ] = switchToBlockType( paragraphs, 'core/list' )!;

		expect( list.attributes.anchor ).toBe( 'first-anchor' );
		expect( list.innerBlocks ).toHaveLength( 2 );
	} );

	it( 'sets no anchor when the first block has none', () => {
		const paragraph = createBlock( 'core/paragraph', {
			content: 'One',
		} );

		const [ list ] = switchToBlockType( paragraph, 'core/list' )!;

		expect( list.attributes.anchor ).toBeUndefined();
	} );
} );
