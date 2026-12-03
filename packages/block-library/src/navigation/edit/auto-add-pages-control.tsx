import {
	parse,
	__unstableSerializeAndClean as serializeAndClean,
	type Block,
} from '@wordpress/blocks';
import { store as coreStore, useEntityRecords } from '@wordpress/core-data';
import { useDispatch, useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { SwitchControl } from '@wordpress/ui';
import { convertToNavigationLinks } from '../../page-list/use-convert-to-navigation-links';
import type { PageListRecord } from '../../page-list/types';

const META_KEY = 'wp_navigation_auto_add_pages';

// The Page List block's own query, so the two share the fetched pages. It
// stops at MAX_PAGE_COUNT, like the Page List's conversion to links.
const MAX_PAGE_COUNT = 100;
const PAGES_QUERY = {
	per_page: MAX_PAGE_COUNT,
	_fields: [ 'id', 'link', 'menu_order', 'parent', 'title', 'type' ],
	orderby: 'menu_order',
	order: 'asc',
};

type PageRecord = PageListRecord & { menu_order: number };

type NavigationMenuRecord = {
	meta?: Record< string, unknown >;
	content?: unknown;
	blocks?: Block[];
};

/**
 * Whether a block is a Page List of every page. A Page List limited to one
 * parent page shows only the pages under it, so the server still adds other
 * new pages next to it.
 *
 * @param block The block.
 */
function isPageListOfAllPages( block: Block ): boolean {
	return block.name === 'core/page-list' && ! block.attributes.parentPageID;
}

function hasPageListOfAllPages( blocks: Block[] ): boolean {
	return blocks.some(
		( block ) =>
			isPageListOfAllPages( block ) ||
			hasPageListOfAllPages( block.innerBlocks )
	);
}

/**
 * Replaces every Page List of all pages in a tree of blocks with links to the
 * pages, the links the Page List shows inside a Navigation block.
 *
 * @param blocks The blocks.
 * @param pages  The pages, sorted as the Page List sorts them.
 */
function replacePageLists( blocks: Block[], pages: PageRecord[] ): Block[] {
	return blocks.flatMap( ( block ) =>
		isPageListOfAllPages( block )
			? convertToNavigationLinks( pages )
			: [
					{
						...block,
						innerBlocks: replacePageLists(
							block.innerBlocks,
							pages
						),
					},
				]
	);
}

type Props = {
	/** The `wp_navigation` post the block displays. */
	menuId: number;
	/**
	 * Class for the wrapper, in place of the default one that sets the
	 * setting apart below a menu's list of links.
	 */
	className?: string;
};

/**
 * The menu's "Auto add new pages" setting.
 *
 * It belongs to the Navigation Menu rather than to the block, so a change is
 * an edit to the menu record and is saved along with the block's other menu
 * edits. It renders nothing, wrapper included, for a user who cannot update
 * the menu, or when the server has no such setting, as in a WordPress release
 * without it.
 *
 * A Page List of all pages already shows every new page, so a menu that
 * holds one shows the setting as on. Switching it off then replaces the Page
 * List with links to the pages it shows, in the same edit, so one undo brings
 * the Page List back. A Page List with more pages than it can turn into links
 * keeps the setting on. A Page List limited to one parent page leaves the
 * setting as saved.
 *
 * @param props
 * @param props.menuId
 * @param props.className
 */
export default function AutoAddPagesControl( {
	menuId,
	className = 'wp-block-navigation__auto-add-pages',
}: Props ) {
	const { canUpdate, hasSetting, isEnabled, editedBlocks, content } =
		useSelect(
			( select ) => {
				const { canUser, getEditedEntityRecord } = select( coreStore );
				const record = getEditedEntityRecord(
					'postType',
					'wp_navigation',
					menuId
				) as NavigationMenuRecord | undefined;
				return {
					canUpdate: !! canUser( 'update', {
						kind: 'postType',
						name: 'wp_navigation',
						id: menuId,
					} ),
					// The REST API lists every registered meta key.
					hasSetting: !! record?.meta && META_KEY in record.meta,
					isEnabled: !! record?.meta?.[ META_KEY ],
					editedBlocks: record?.blocks,
					content: record?.content,
				};
			},
			[ menuId ]
		);
	// The menu's blocks, as edited. A menu the editor has not loaded yet only
	// has its content.
	const menuBlocks = useMemo(
		() =>
			editedBlocks ??
			( typeof content === 'string' ? parse( content ) : [] ),
		[ editedBlocks, content ]
	);
	const hasMenuPageList = hasPageListOfAllPages( menuBlocks );
	const { records: pages, totalItems } = useEntityRecords< PageRecord >(
		'postType',
		'page',
		PAGES_QUERY,
		{ enabled: hasMenuPageList }
	);
	const canConvertPageList =
		!! pages && totalItems !== null && totalItems <= MAX_PAGE_COUNT;
	const { editEntityRecord } = useDispatch( coreStore );

	if ( ! canUpdate || ! hasSetting ) {
		return null;
	}

	const setEnabled = ( value: boolean ) => {
		if ( value || ! hasMenuPageList ) {
			editEntityRecord( 'postType', 'wp_navigation', menuId, {
				meta: { [ META_KEY ]: value },
			} );
			return;
		}
		if ( ! pages ) {
			return;
		}
		const sortedPages = [ ...pages ].sort(
			( a, b ) =>
				a.menu_order - b.menu_order ||
				a.title.rendered.localeCompare( b.title.rendered )
		);
		editEntityRecord( 'postType', 'wp_navigation', menuId, {
			blocks: replacePageLists( menuBlocks, sortedPages ),
			content: ( { blocks = [] }: { blocks?: Block[] } ) =>
				serializeAndClean( blocks ),
			meta: { [ META_KEY ]: false },
		} );
	};

	return (
		<div className={ className }>
			<SwitchControl
				label={ __( 'Auto add new pages' ) }
				description={ __(
					'Adds pages to this navigation when they are published.'
				) }
				checked={ isEnabled || hasMenuPageList }
				disabled={ hasMenuPageList && ! canConvertPageList }
				onCheckedChange={ setEnabled }
			/>
		</div>
	);
}
