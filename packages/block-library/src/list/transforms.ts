import { createBlock } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { create, split, toHTMLString } from '@wordpress/rich-text';
import { createListBlockFromDOMElement } from './utils';
import type { BlockModule } from '../utils/types';
import type {
	ListAttributes,
	ListContentSchemaArgs,
	ListTransformBlockAttributes,
} from './types';

function getListContentSchema( {
	phrasingContentSchema,
}: ListContentSchemaArgs ) {
	const listContentSchema: Record< string, Record< string, unknown > > = {
		...phrasingContentSchema,
		ul: {},
		ol: { attributes: [ 'type', 'start', 'reversed' ] },
	};

	// Recursion is needed.
	// Possible: ul > li > ul.
	// Impossible: ul > ul.
	[ 'ul', 'ol' ].forEach( ( tag ) => {
		listContentSchema[ tag ].children = {
			li: {
				children: listContentSchema,
			},
		};
	} );

	return listContentSchema;
}

function getListContentFlat( blocks: Block[] ): unknown[] {
	return blocks.flatMap( ( { name, attributes, innerBlocks = [] } ) => {
		if ( name === 'core/list-item' ) {
			return [ attributes.content, ...getListContentFlat( innerBlocks ) ];
		}
		return getListContentFlat( innerBlocks );
	} );
}

const transforms = {
	from: [
		{
			type: 'block',
			isMultiBlock: true,
			blocks: [ 'core/paragraph', 'core/heading' ],
			transform: ( blockAttributes: ListTransformBlockAttributes[] ) => {
				let childBlocks: Block[] = [];
				if ( blockAttributes.length > 1 ) {
					childBlocks = blockAttributes.map( ( { content } ) => {
						return createBlock( 'core/list-item', { content } );
					} );
				} else if ( blockAttributes.length === 1 ) {
					const value = create( {
						html: blockAttributes[ 0 ].content,
					} );
					childBlocks = split( value, '\n' )!.map( ( result ) => {
						return createBlock( 'core/list-item', {
							content: toHTMLString( { value: result } ),
						} );
					} );
				}
				return createBlock(
					'core/list',
					{
						// @ts-expect-error Bug: `blockAttributes` is an array, so the anchor is always lost.
						anchor: blockAttributes.anchor,
					},
					childBlocks
				);
			},
		},
		{
			type: 'raw',
			selector: 'ol,ul',
			schema: ( args: ListContentSchemaArgs ) => ( {
				ol: getListContentSchema( args ).ol,
				ul: getListContentSchema( args ).ul,
			} ),
			transform: createListBlockFromDOMElement,
		},
		...[ '*', '-' ].map( ( prefix ) => ( {
			type: 'prefix',
			prefix,
			transform( content: string ) {
				return createBlock( 'core/list', {}, [
					createBlock( 'core/list-item', { content } ),
				] );
			},
		} ) ),
		...[ '1.', '1)' ].map( ( prefix ) => ( {
			type: 'prefix',
			prefix,
			transform( content: string ) {
				return createBlock(
					'core/list',
					{
						ordered: true,
					},
					[ createBlock( 'core/list-item', { content } ) ]
				);
			},
		} ) ),
	],
	to: [
		...[ 'core/paragraph', 'core/heading' ].map( ( block ) => ( {
			type: 'block',
			blocks: [ block ],
			transform: (
				_attributes: ListAttributes,
				childBlocks: Block[]
			) => {
				return getListContentFlat( childBlocks ).map( ( content ) =>
					createBlock( block, {
						content,
					} )
				);
			},
		} ) ),
	],
};

export default transforms as unknown as NonNullable<
	BlockModule< ListAttributes >[ 'settings' ]
>[ 'transforms' ];
