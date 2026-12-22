import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import {
	createBlock,
	getBlockTypes,
	registerBlockType,
	store as blocksStore,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { Block, BlockType } from '@wordpress/blocks';
import type { PropsWithChildren } from 'react';
import { store } from '../../../store';
import useOnBlockDrop from '..';

const align = { type: 'string' } as const;
const layout = { type: 'object' } as const;

const BLOCKS: Record< string, BlockType[ 'attributes' ] > = {
	'core/image': { align },
	'core/gallery': { align, layout },
	'test/content': { align },
	'test/group': { align, layout },
	'test/group-without-align': { layout },
};

describe( 'useOnBlockDrop', () => {
	let registry: ReturnType< typeof createRegistry >;

	beforeAll( () => {
		Object.entries( BLOCKS ).forEach( ( [ name, attributes ] ) =>
			registerBlockType( name, {
				apiVersion: 3,
				title: name,
				category: 'text',
				attributes,
				save: () => null,
			} )
		);
	} );

	afterAll( () => {
		Object.keys( BLOCKS ).forEach( ( name ) =>
			unregisterBlockType( name )
		);
	} );

	beforeEach( () => {
		registry = createRegistry();
		registry.register( store );
		registry.register( blocksStore );
		registry.dispatch( blocksStore ).addBlockTypes( getBlockTypes() );
		registry.dispatch( blocksStore ).setGroupingBlockName( 'test/group' );
	} );

	/**
	 * Drops a block beside another one.
	 *
	 * @param target      The block to drop beside.
	 * @param dropped     The dragged block.
	 * @param nearestSide The side of the target to drop on.
	 * @return The root blocks after the drop.
	 */
	function dropBeside(
		target: Block,
		dropped: Block,
		nearestSide: 'left' | 'right' = 'right'
	) {
		registry.dispatch( store ).resetBlocks( [ target, dropped ] );

		const { result } = renderHook(
			() => useOnBlockDrop( '', 0, { operation: 'group', nearestSide } ),
			{
				wrapper: ( { children }: PropsWithChildren ) => (
					<RegistryProvider value={ registry }>
						{ children }
					</RegistryProvider>
				),
			}
		);
		const data: Record< string, string > = {
			'wp-blocks': JSON.stringify( {
				type: 'block',
				srcRootClientId: '',
				srcClientIds: [ dropped.clientId ],
			} ),
		};
		result.current( {
			dataTransfer: {
				files: [],
				items: [],
				getData: ( type: string ) => data[ type ] ?? '',
			},
		} as unknown as DragEvent );

		return registry.select( store ).getBlocks();
	}

	it.each( [
		[ 'full', undefined, 'full' ],
		[ 'wide', undefined, 'wide' ],
		[ undefined, 'full', 'full' ],
		[ 'wide', 'full', 'full' ],
		[ 'full', 'wide', 'full' ],
		[ 'left', undefined, undefined ],
		[ 'center', 'right', undefined ],
		[ undefined, undefined, undefined ],
	] )(
		'wraps a target aligned %s and a dropped block aligned %s in a block aligned %s',
		( targetAlign, droppedAlign, expected ) => {
			const blocks = dropBeside(
				createBlock( 'test/content', { align: targetAlign } ),
				createBlock( 'test/content', { align: droppedAlign } )
			);

			expect( blocks ).toHaveLength( 1 );
			expect( blocks[ 0 ].name ).toBe( 'test/group' );
			expect( blocks[ 0 ].attributes.align ).toBe( expected );
			expect(
				blocks[ 0 ].innerBlocks.map(
					( { attributes } ) => attributes.align
				)
			).toEqual( [ targetAlign, droppedAlign ] );
		}
	);

	it( 'keeps the alignment when dropping on the left side', () => {
		const [ row ] = dropBeside(
			createBlock( 'test/content', { align: 'full' } ),
			createBlock( 'test/content' ),
			'left'
		);

		expect( row.attributes.align ).toBe( 'full' );
	} );

	it( 'keeps the alignment when images are wrapped in a gallery', () => {
		const [ gallery ] = dropBeside(
			createBlock( 'core/image', { align: 'wide' } ),
			createBlock( 'core/image' )
		);

		expect( gallery.name ).toBe( 'core/gallery' );
		expect( gallery.attributes.align ).toBe( 'wide' );
	} );

	it( 'does not add the alignment to a grouping block without that attribute', () => {
		registry
			.dispatch( blocksStore )
			.setGroupingBlockName( 'test/group-without-align' );
		const [ group ] = dropBeside(
			createBlock( 'test/content', { align: 'full' } ),
			createBlock( 'test/content' )
		);

		expect( group.name ).toBe( 'test/group-without-align' );
		expect( group.attributes ).not.toHaveProperty( 'align' );
	} );
} );
