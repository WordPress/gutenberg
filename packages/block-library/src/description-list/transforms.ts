import { createBlock, getBlockAttributes } from '@wordpress/blocks';
import type { Block, BlockType } from '@wordpress/blocks';
import isEmptyRichTextContent from './is-empty-rich-text-content';

/**
 * Returns the terms and descriptions of a `dl` element, including those
 * grouped in `div` wrappers, which the HTML spec allows.
 *
 * @param node The `dl` element.
 *
 * @return The `dt` and `dd` elements in document order.
 */
function getDescriptionListItems( node: Element ) {
	return Array.from( node.children )
		.flatMap( ( child ) =>
			child.tagName === 'DIV' ? Array.from( child.children ) : [ child ]
		)
		.filter(
			( child ) => child.tagName === 'DT' || child.tagName === 'DD'
		);
}

/**
 * Converts terms and descriptions to list items. Each description is nested
 * under the term before it. A description with no term before it becomes a
 * top-level item. Items with neither content nor descriptions are left out.
 *
 * @param blocks The inner blocks of a Description List.
 *
 * @return The List Item blocks.
 */
function getListItems( blocks: Block[] ) {
	const groups: { block: Block; details: Block[] }[] = [];

	for ( const block of blocks ) {
		const group = groups.at( -1 );
		if (
			block.name === 'core/description-detail' &&
			group?.block.name === 'core/description-term'
		) {
			group.details.push( block );
		} else {
			groups.push( { block, details: [] } );
		}
	}

	const hasContent = ( { attributes }: Block ) =>
		! isEmptyRichTextContent( attributes.content );
	const createListItem = (
		{ attributes: { content, anchor } }: Block,
		innerBlocks: Block[] = []
	) => createBlock( 'core/list-item', { content, anchor }, innerBlocks );

	return groups.flatMap( ( { block, details } ) => {
		const nestedItems = details
			.filter( hasContent )
			.map( ( detail ) => createListItem( detail ) );

		if ( ! nestedItems.length ) {
			return hasContent( block ) ? [ createListItem( block ) ] : [];
		}

		return [
			createListItem( block, [
				createBlock( 'core/list', {}, nestedItems ),
			] ),
		];
	} );
}

const transforms: BlockType[ 'transforms' ] = {
	from: [
		{
			type: 'raw',
			selector: 'dl',
			schema: ( { phrasingContentSchema } ) => ( {
				dl: {
					children: {
						dt: { children: phrasingContentSchema },
						dd: { children: phrasingContentSchema },
					},
				},
			} ),
			transform: ( node ) =>
				createBlock(
					'core/description-list',
					{},
					getDescriptionListItems( node ).map( ( item ) => {
						const blockName =
							item.tagName === 'DT'
								? 'core/description-term'
								: 'core/description-detail';
						return createBlock(
							blockName,
							getBlockAttributes( blockName, item.outerHTML )
						);
					} )
				),
		},
	],
	to: [
		{
			type: 'block',
			blocks: [ 'core/list' ],
			transform: ( { anchor }, innerBlocks ) => {
				const items = getListItems( innerBlocks );
				return createBlock(
					'core/list',
					{ anchor },
					// Keep an empty item to type in when there is no content.
					items.length ? items : [ createBlock( 'core/list-item' ) ]
				);
			},
		},
	],
};

export default transforms;
