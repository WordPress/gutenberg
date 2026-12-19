import { describe, expect, it } from 'vitest';
import type { Block, BlockType } from '@wordpress/blocks';
import { addMergeCallback, addTransforms } from '../note-merge';

type Attributes = Record< string, any >;

const merge = ( attributes: Attributes, attributesToMerge: Attributes ) => ( {
	content: attributes.content + attributesToMerge.content,
} );

function withNotes( settings: Record< string, unknown > ) {
	return addMergeCallback( settings as unknown as BlockType ) as unknown as {
		merge: ( a: Attributes, b: Attributes ) => Attributes;
	};
}

describe( 'addMergeCallback', () => {
	it( 'adds the note IDs of the merged block', () => {
		const settings = withNotes( { merge } );
		expect(
			settings.merge(
				{
					content: 'one',
					metadata: { name: 'One', noteId: [ 1 ] },
				},
				{
					content: 'two',
					metadata: { name: 'Two', noteId: [ 2, 1 ] },
				}
			)
		).toEqual( {
			content: 'onetwo',
			metadata: { name: 'One', noteId: [ 1, 2 ] },
		} );
	} );
} );

function block(
	name: string,
	noteId?: number[],
	innerBlocks: Block[] = []
): Block {
	return {
		clientId: name,
		name,
		isValid: true,
		attributes: noteId ? { metadata: { noteId } } : {},
		innerBlocks,
	} as unknown as Block;
}

describe( 'addTransforms', () => {
	it( 'keeps the note when a block is switched to another block', () => {
		const result = block( 'core/heading' );
		expect(
			addTransforms( result, [ block( 'core/paragraph', [ 1 ] ) ], 0, [
				result,
			] ).attributes.metadata
		).toEqual( { noteId: [ 1 ] } );
	} );

	it( 'keeps the note when a paragraph is switched to a list', () => {
		const result = block( 'core/list', undefined, [
			block( 'core/list-item' ),
		] );
		expect(
			addTransforms( result, [ block( 'core/paragraph', [ 1 ] ) ], 0, [
				result,
			] ).attributes.metadata
		).toEqual( { noteId: [ 1 ] } );
	} );

	it( 'keeps the notes when several paragraphs are switched to one list', () => {
		const result = block( 'core/list', undefined, [
			block( 'core/list-item' ),
			block( 'core/list-item' ),
		] );
		expect(
			addTransforms(
				result,
				[
					block( 'core/paragraph', [ 1 ] ),
					block( 'core/paragraph', [ 2 ] ),
				],
				0,
				[ result ]
			).attributes.metadata
		).toEqual( { noteId: [ 1, 2 ] } );
	} );

	it( 'does not copy the notes to a block that wraps the noted blocks', () => {
		const result = block( 'core/group', undefined, [
			block( 'core/paragraph', [ 1 ] ),
		] );
		expect(
			addTransforms( result, [ block( 'core/paragraph', [ 1 ] ) ], 0, [
				result,
			] )
		).toBe( result );
	} );
} );
