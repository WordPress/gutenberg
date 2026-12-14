import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	__unstableGetInnerBlocksProps as getInnerBlocksProps,
	createBlock,
	registerBlockType,
	serialize,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { createElement } from '@wordpress/element';
import {
	applySlotFills,
	createOverrideBlocks,
	getFillsFromOverrideBlocks,
	getSerializedSlots,
	getSlotName,
	hasOverrideBlocks,
	restoreSlotContent,
	updateSlotFills,
} from '../slot-fills';

const paragraph = ( content: string ) =>
	createBlock( 'core/paragraph', { content } );
const slot = ( name: string, innerBlocks: Block[] ) =>
	createBlock( 'core/slot', { name }, innerBlocks );

/**
 * A template part: a header, then a Slot in a container, then a synced
 * pattern whose own Slots aren't the template part's.
 *
 * @param mainText The text of the paragraph in the "Main" Slot.
 * @return The blocks.
 */
function createSourceBlocks( mainText = 'Default' ) {
	return [
		paragraph( 'Header' ),
		createBlock( 'test/container', {}, [
			slot( 'Main', [ paragraph( mainText ) ] ),
		] ),
		createBlock( 'core/block', { ref: 1 }, [
			slot( 'Nested', [ paragraph( 'Not this one' ) ] ),
		] ),
	];
}

function getMainText( blocks: Block[] ) {
	return blocks[ 1 ].innerBlocks[ 0 ].innerBlocks[ 0 ].attributes.content;
}

describe( 'slot fills', () => {
	beforeAll( () => {
		const container = () => createElement( 'div', getInnerBlocksProps() );
		registerBlockType( 'core/paragraph', {
			apiVersion: 3,
			title: 'Paragraph',
			category: 'text',
			attributes: {
				content: { type: 'string', source: 'html', selector: 'p' },
			},
			save: ( { attributes } ) =>
				createElement( 'p', {
					dangerouslySetInnerHTML: { __html: attributes.content },
				} ),
		} );
		for ( const name of [
			'core/slot',
			'core/override',
			'test/container',
		] ) {
			registerBlockType( name, {
				apiVersion: 3,
				title: name,
				category: 'design',
				attributes: { name: { type: 'string' } },
				save: container,
			} );
		}
		registerBlockType( 'core/block', {
			apiVersion: 3,
			title: 'Pattern',
			category: 'reusable',
			attributes: { ref: { type: 'number' } },
			save: () => null,
		} );
	} );

	afterAll( () => {
		for ( const name of [
			'core/paragraph',
			'core/slot',
			'core/override',
			'test/container',
			'core/block',
		] ) {
			unregisterBlockType( name );
		}
	} );

	it( 'reads the name of a Slot block', () => {
		expect( getSlotName( slot( 'Main', [] ) ) ).toBe( 'Main' );
		expect( getSlotName( slot( '', [] ) ) ).toBeUndefined();
		expect( getSlotName( paragraph( 'Main' ) ) ).toBeUndefined();
	} );

	it( 'finds the Slots of a source, but not those of a synced pattern in it', () => {
		const slots = getSerializedSlots( createSourceBlocks() );
		expect( Object.keys( slots ) ).toEqual( [ 'Main' ] );
		expect( slots.Main ).toContain( 'Default' );
	} );

	it( 'uses the first Slot when two have the same name', () => {
		const slots = getSerializedSlots( [
			slot( 'Main', [ paragraph( 'First' ) ] ),
			slot( 'Main', [ paragraph( 'Second' ) ] ),
		] );
		expect( slots.Main ).toContain( 'First' );
	} );

	it( 'fills a Slot, and returns the same blocks without fills', () => {
		const blocks = createSourceBlocks();
		expect( applySlotFills( blocks, {} ) ).toBe( blocks );

		const fills = getSerializedSlots( createSourceBlocks( 'Filled' ) );
		const filled = applySlotFills( blocks, fills );
		expect( getMainText( filled ) ).toBe( 'Filled' );
		expect( filled[ 0 ] ).toBe( blocks[ 0 ] );
		expect( filled[ 2 ] ).toBe( blocks[ 2 ] );
	} );

	it( 'fills only the first Slot with a name', () => {
		const filled = applySlotFills(
			[
				slot( 'Main', [ paragraph( 'First' ) ] ),
				slot( 'Main', [ paragraph( 'Second' ) ] ),
			],
			{ Main: serialize( [ paragraph( 'Filled' ) ] ) }
		);
		expect( filled[ 0 ].innerBlocks[ 0 ].attributes.content ).toBe(
			'Filled'
		);
		expect( filled[ 1 ].innerBlocks[ 0 ].attributes.content ).toBe(
			'Second'
		);
	} );

	it( 'restores the source content of the Slots after an edit', () => {
		const source = createSourceBlocks();
		const edited = createSourceBlocks( 'Filled' );
		edited[ 0 ] = paragraph( 'New header' );

		const restored = restoreSlotContent( edited, source );
		expect( restored[ 0 ].attributes.content ).toBe( 'New header' );
		expect( getMainText( restored ) ).toBe( 'Default' );
	} );

	it( 'saves a fill for a Slot edited by the user', () => {
		const sourceSlots = getSerializedSlots( createSourceBlocks() );
		const fills = updateSlotFills(
			undefined,
			createSourceBlocks( 'Filled' ),
			sourceSlots,
			true
		);
		expect( fills?.Main ).toContain( 'Filled' );
	} );

	it( 'only updates an existing fill for a change the user didn’t make', () => {
		const sourceSlots = getSerializedSlots( createSourceBlocks() );
		const edited = createSourceBlocks( 'Changed on load' );

		expect(
			updateSlotFills( undefined, edited, sourceSlots, false )
		).toBeUndefined();
		expect(
			updateSlotFills( { Main: 'Old' }, edited, sourceSlots, false )?.Main
		).toContain( 'Changed on load' );
	} );

	it( 'removes a fill that matches the source again, and keeps unused fills', () => {
		const sourceSlots = getSerializedSlots( createSourceBlocks() );
		expect(
			updateSlotFills(
				{ Main: 'Old', Gone: 'Kept' },
				createSourceBlocks(),
				sourceSlots,
				true
			)
		).toEqual( { Gone: 'Kept' } );
	} );

	it( 'reads and creates Override blocks', () => {
		const overrideBlocks = [
			createBlock( 'core/override', { name: 'Main' }, [
				paragraph( 'Filled' ),
			] ),
		];
		expect( hasOverrideBlocks( overrideBlocks ) ).toBe( true );
		expect( hasOverrideBlocks( createSourceBlocks() ) ).toBe( false );

		const fills = getFillsFromOverrideBlocks( overrideBlocks );
		expect( fills?.Main ).toContain( 'Filled' );
		expect( getFillsFromOverrideBlocks( [] ) ).toBeUndefined();

		const [ created, ...rest ] = createOverrideBlocks( fills );
		expect( rest ).toHaveLength( 0 );
		expect( created.name ).toBe( 'core/override' );
		expect( created.attributes.name ).toBe( 'Main' );
		expect( created.innerBlocks[ 0 ].attributes.content ).toBe( 'Filled' );
		expect( createOverrideBlocks( undefined ) ).toEqual( [] );
	} );
} );
