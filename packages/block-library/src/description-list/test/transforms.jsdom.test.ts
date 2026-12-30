import { beforeAll, describe, expect, it } from 'vitest';
import {
	createBlock,
	registerBlockType,
	switchToBlockType,
} from '@wordpress/blocks';
import type { Block, BlockConfiguration } from '@wordpress/blocks';
import { metadata, settings } from '../index';
import detailMetadata from '../../description-detail/block.json';
import termMetadata from '../../description-term/block.json';
import listMetadata from '../../list/block.json';
import listItemMetadata from '../../list-item/block.json';

const term = ( content: string, anchor?: string ) =>
	createBlock( 'core/description-term', { content, anchor } );
const detail = ( content: string, anchor?: string ) =>
	createBlock( 'core/description-detail', { content, anchor } );

function transformToList( innerBlocks: Block[], anchor?: string ) {
	const blocks = switchToBlockType(
		createBlock( 'core/description-list', { anchor }, innerBlocks ),
		'core/list'
	)!;
	expect( blocks ).toHaveLength( 1 );
	expect( blocks[ 0 ].name ).toBe( 'core/list' );
	return blocks[ 0 ];
}

/**
 * Returns the items of a List as `[ content, nestedItems ]` pairs.
 *
 * @param list The List block.
 */
function getItems( list: Block ): unknown[] {
	return list.innerBlocks.map( ( { attributes, innerBlocks } ) => [
		String( attributes.content ),
		innerBlocks.flatMap( getItems ),
	] );
}

describe( 'Description List transforms', () => {
	beforeAll( () => {
		registerBlockType(
			metadata as unknown as BlockConfiguration,
			settings as Partial< BlockConfiguration >
		);
		[
			termMetadata,
			detailMetadata,
			listMetadata,
			listItemMetadata,
		].forEach( ( blockMetadata ) =>
			registerBlockType( blockMetadata as unknown as BlockConfiguration, {
				edit: () => null,
			} )
		);
	} );

	it( 'nests each description under its term when it becomes a List', () => {
		const list = transformToList( [
			term( '<strong>A</strong>' ),
			detail( 'A1' ),
			detail( 'A2' ),
			term( 'B' ),
			detail( 'B1' ),
		] );

		expect( getItems( list ) ).toEqual( [
			[
				'<strong>A</strong>',
				[
					[ 'A1', [] ],
					[ 'A2', [] ],
				],
			],
			[ 'B', [ [ 'B1', [] ] ] ],
		] );
	} );

	it( 'nests a description shared by several terms under the last term', () => {
		const list = transformToList( [
			term( 'A' ),
			term( 'B' ),
			detail( 'Shared' ),
		] );

		expect( getItems( list ) ).toEqual( [
			[ 'A', [] ],
			[ 'B', [ [ 'Shared', [] ] ] ],
		] );
	} );

	it( 'keeps descriptions that have no term as top-level items', () => {
		const list = transformToList( [
			detail( 'First' ),
			detail( 'Second' ),
			term( 'A' ),
			detail( 'A1' ),
		] );

		expect( getItems( list ) ).toEqual( [
			[ 'First', [] ],
			[ 'Second', [] ],
			[ 'A', [ [ 'A1', [] ] ] ],
		] );
	} );

	it( 'leaves out empty items but keeps an empty term that has a description', () => {
		const list = transformToList( [
			term( 'A' ),
			detail( '' ),
			term( '' ),
			detail( 'B1' ),
			term( '' ),
			detail( '' ),
		] );

		expect( getItems( list ) ).toEqual( [
			[ 'A', [] ],
			[ '', [ [ 'B1', [] ] ] ],
		] );
	} );

	it( 'becomes a List with one empty item when it has no content', () => {
		const list = transformToList( [ term( '' ), detail( '' ) ] );

		expect( getItems( list ) ).toEqual( [ [ '', [] ] ] );
	} );

	it( 'keeps the anchors of the list, terms and descriptions', () => {
		const list = transformToList(
			[ term( 'A', 'term' ), detail( 'A1', 'detail' ) ],
			'glossary'
		);
		const [ item ] = list.innerBlocks;

		expect( list.attributes.anchor ).toBe( 'glossary' );
		expect( item.attributes.anchor ).toBe( 'term' );
		expect( item.innerBlocks[ 0 ].innerBlocks[ 0 ].attributes.anchor ).toBe(
			'detail'
		);
	} );
} );
