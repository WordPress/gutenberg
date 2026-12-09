import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	createBlock,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { serializeCopiedBlocks } from '../utils';
import { prepareCopiedBlocksKey } from '../../../store/private-keys';

const BLOCK = 'test/copied-block';

beforeAll( () => {
	registerBlockType( BLOCK, {
		apiVersion: 3,
		title: 'Copied block',
		category: 'text',
		attributes: {
			content: { type: 'string' },
			secret: { type: 'string' },
		},
		edit: () => null,
		save: () => null,
	} );
} );

afterAll( () => {
	unregisterBlockType( BLOCK );
} );

describe( 'serializeCopiedBlocks', () => {
	it( 'serializes the blocks as they are when no setting prepares them', () => {
		const block = createBlock( BLOCK, { content: 'a', secret: 'b' } );

		expect( serializeCopiedBlocks( [ block ] ) ).toBe(
			`<!-- wp:${ BLOCK } {"content":"a","secret":"b"} /-->`
		);
	} );

	it( 'serializes what the prepareCopiedBlocks setting returns', () => {
		const settings = {
			[ prepareCopiedBlocksKey ]: ( blocks: Block[] ) =>
				blocks.map( ( { attributes, ...block } ) => ( {
					...block,
					attributes: { content: attributes.content },
				} ) ),
		};
		const block = createBlock( BLOCK, { content: 'a', secret: 'b' } );

		expect( serializeCopiedBlocks( [ block ], settings ) ).toBe(
			`<!-- wp:${ BLOCK } {"content":"a"} /-->`
		);
	} );
} );
