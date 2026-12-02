import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	createBlock,
	registerBlockType,
	switchToBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import {
	metadata as pullquoteMetadata,
	settings as pullquoteSettings,
} from '../index';
import paragraphMetadata from '../../paragraph/block.json';

describe( 'Pullquote transforms', () => {
	beforeAll( () => {
		registerBlockType(
			pullquoteMetadata as unknown as BlockConfiguration,
			pullquoteSettings as unknown as Partial< BlockConfiguration >
		);
		registerBlockType( paragraphMetadata as unknown as BlockConfiguration, {
			edit: () => null,
		} );
	} );

	afterAll( () => {
		unregisterBlockType( pullquoteMetadata.name );
		unregisterBlockType( paragraphMetadata.name );
	} );

	it( 'keeps the anchor of a Paragraph turned into a Pullquote', () => {
		const paragraph = createBlock( 'core/paragraph', {
			content: 'One',
			anchor: 'my-anchor',
		} );

		const [ pullquote ] = switchToBlockType( paragraph, 'core/pullquote' )!;

		expect( pullquote.attributes.anchor ).toBe( 'my-anchor' );
	} );

	it( 'keeps the anchor of the first block when several Paragraphs are turned into a Pullquote', () => {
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

		const [ pullquote ] = switchToBlockType(
			paragraphs,
			'core/pullquote'
		)!;

		expect( pullquote.attributes.anchor ).toBe( 'first-anchor' );
	} );

	it( 'sets no anchor when the first Paragraph has none', () => {
		const paragraph = createBlock( 'core/paragraph', {
			content: 'One',
		} );

		const [ pullquote ] = switchToBlockType( paragraph, 'core/pullquote' )!;

		expect( pullquote.attributes.anchor ).toBeUndefined();
	} );
} );
