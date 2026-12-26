import { createBlock, parse } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { applyFilters } from '@wordpress/hooks';
import { buildNavigationLinkEntityBinding } from '../navigation-link/shared/use-entity-binding';
import type { MenuItemsToBlocksResult, WPNavMenuItem } from './types';

/**
 * Convert a flat menu item structure to a nested blocks structure.
 *
 * @param menuItems An array of menu items.
 *
 * @return An array of blocks.
 */
export default function menuItemsToBlocks(
	menuItems: WPNavMenuItem[]
): MenuItemsToBlocksResult;
export default function menuItemsToBlocks(
	menuItems?: WPNavMenuItem[] | null
): MenuItemsToBlocksResult | null;
export default function menuItemsToBlocks(
	menuItems?: WPNavMenuItem[] | null
): MenuItemsToBlocksResult | null {
	if ( ! menuItems ) {
		return null;
	}

	const menuTree = createDataTree( menuItems );
	const blocks = mapMenuItemsToBlocks( menuTree );
	return applyFilters(
		'blocks.navigation.__unstableMenuItemsToBlocks',
		blocks,
		menuItems
	) as MenuItemsToBlocksResult;
}

/**
 * A recursive function that maps menu item nodes to blocks.
 *
 * @param menuItems An array of WPNavMenuItem items.
 * @param level     An integer representing the nesting level.
 * @return Object containing innerBlocks and mapping.
 */
function mapMenuItemsToBlocks(
	menuItems: WPNavMenuItem[],
	level = 0
): MenuItemsToBlocksResult {
	let mapping: Record< number, string > = {};

	// The menuItem should be in menu_order sort order.
	const sortedItems = menuItems.toSorted(
		( a, b ) => a.menu_order - b.menu_order
	);

	const innerBlocks: Block[] = sortedItems.map( ( menuItem ) => {
		if ( menuItem.type === 'block' ) {
			const [ block ] = parse( menuItem.content!.raw! );

			if ( ! block ) {
				return createBlock( 'core/freeform', {
					content: menuItem.content,
				} );
			}

			return block;
		}

		const blockType = menuItem.children?.length
			? 'core/navigation-submenu'
			: 'core/navigation-link';

		const attributes = menuItemToBlockAttributes(
			menuItem,
			blockType,
			level
		);

		// If there are children recurse to build those nested blocks.
		const {
			innerBlocks: nestedBlocks = [], // alias to avoid shadowing
			mapping: nestedMapping = {}, // alias to avoid shadowing
		}: Partial< MenuItemsToBlocksResult > = menuItem.children?.length
			? mapMenuItemsToBlocks( menuItem.children, level + 1 )
			: {};

		// Update parent mapping with nested mapping.
		mapping = {
			...mapping,
			...nestedMapping,
		};

		// Create block with nested "innerBlocks".
		const block = createBlock( blockType, attributes, nestedBlocks );

		// Create mapping for menuItem -> block.
		mapping[ menuItem.id ] = block.clientId;

		return block;
	} );

	return {
		innerBlocks,
		mapping,
	};
}

/**
 * Convert block attributes to menu item.
 *
 * @param menuItem  the menu item to be converted to block attributes.
 * @param blockType The block type.
 * @param level     An integer representing the nesting level.
 * @return the block attributes converted from the WPNavMenuItem item.
 */
function menuItemToBlockAttributes(
	menuItem: WPNavMenuItem,
	blockType: string,
	level: number
): Record< string, unknown > {
	let { object } = menuItem;
	const {
		title: menuItemTitleField,
		xfn,
		classes,
		// eslint-disable-next-line camelcase
		attr_title,
		// eslint-disable-next-line camelcase
		object_id,
		description,
		url,
		type: menuItemTypeField,
		target,
	} = menuItem;
	// For historical reasons, the `core/navigation-link` variation type is `tag`
	// whereas WP Core expects `post_tag` as the `object` type.
	// To avoid writing a block migration we perform a conversion here.
	// See also inverse equivalent in `blockAttributesToMenuItem`.
	if ( object && object === 'post_tag' ) {
		object = 'tag';
	}

	// Replace every underscore so that `post_type_archive` becomes `post-type-archive`.
	const inferredKind = menuItemTypeField?.replaceAll( '_', '-' ) || 'custom';

	return {
		label: menuItemTitleField?.rendered || '',
		...( object?.length && {
			type: object,
		} ),
		kind: inferredKind,
		url: url || '',
		...( xfn?.length &&
			xfn.join( ' ' ).trim() && {
				rel: xfn.join( ' ' ).trim(),
			} ),
		...( classes?.length &&
			classes.join( ' ' ).trim() && {
				className: classes.join( ' ' ).trim(),
			} ),
		/* eslint-disable camelcase */
		...( attr_title?.length && {
			title: attr_title,
		} ),
		...( object_id &&
			( inferredKind === 'post-type' || inferredKind === 'taxonomy' ) && {
				id: object_id,
				metadata: {
					bindings: buildNavigationLinkEntityBinding( inferredKind ),
				},
			} ),
		/* eslint-enable camelcase */
		...( description?.length && {
			description,
		} ),
		...( target === '_blank' && {
			opensInNewTab: true,
		} ),
		...( blockType === 'core/navigation-submenu' && {
			isTopLevelItem: level === 0,
		} ),
		...( blockType === 'core/navigation-link' && {
			isTopLevelLink: level === 0,
		} ),
	};
}

/**
 * Creates a nested, hierarchical tree representation from unstructured data that
 * has an inherent relationship defined between individual items.
 *
 * For example, by default, each element in the dataset should have an `id` and
 * `parent` property where the `parent` property indicates a relationship between
 * the current item and another item with a matching `id` properties.
 *
 * This is useful for building linked lists of data from flat data structures.
 *
 * @param dataset  linked data to be rearranged into a hierarchical tree based on relational fields.
 * @param id       the property which uniquely identifies each entry within the array.
 * @param relation the property which identifies how the current item is related to other items in the data (if at all).
 * @return a nested array of parent/child relationships
 */
function createDataTree(
	dataset: WPNavMenuItem[],
	id: keyof WPNavMenuItem = 'id',
	relation: keyof WPNavMenuItem = 'parent'
): WPNavMenuItem[] {
	const hashTable: Record< string, WPNavMenuItem > = Object.create( null );
	const dataTree: WPNavMenuItem[] = [];

	for ( const data of dataset ) {
		const idKey = String( data[ id ] );
		const relationVal = data[ relation ];
		const relationKey = relationVal ? String( relationVal ) : '';
		hashTable[ idKey ] = {
			...data,
			children: [],
		};
		if ( relationKey ) {
			hashTable[ relationKey ] =
				hashTable[ relationKey ] || ( {} as WPNavMenuItem );
			hashTable[ relationKey ].children =
				hashTable[ relationKey ].children || [];
			hashTable[ relationKey ].children.push( hashTable[ idKey ] );
		} else {
			dataTree.push( hashTable[ idKey ] );
		}
	}

	return dataTree;
}
