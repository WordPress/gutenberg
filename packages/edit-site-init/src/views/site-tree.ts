import { parse } from '@wordpress/block-serialization-default-parser';

/**
 * A block, in the one shape this reads: the editor's and the serialized
 * document's name their parts differently.
 */
export interface TreeBlock {
	name: string;
	attributes: Record< string, any >;
	innerBlocks: TreeBlock[];
}

/**
 * A template, a template part, a pattern or a menu, as its entity record.
 */
export interface DocumentRecord {
	id: string | number;
	/**
	 * Set once the document has been edited, and ahead of its content then.
	 */
	blocks?: TreeBlock[];
	content?: unknown;
	area?: string;
}

export interface PageRecord {
	id: number;
	title?: { rendered?: string; raw?: string };
	parent?: number;
	status?: string;
	menu_order?: number;
}

/**
 * Gives a document's record, or `undefined` while there is none to give.
 */
export type GetDocument = (
	postType: string,
	id: string | number
) => DocumentRecord | undefined;

/**
 * Somewhere the header's menu leads to.
 */
export interface SiteTreeItem {
	/**
	 * Unique in the tree, and the same from one reading to the next.
	 */
	key: string;
	/**
	 * What the menu calls it, which may hold markup. A page listed by a Page
	 * List goes by its own title instead.
	 */
	label: string;
	/**
	 * What kind of place it is: a post type, a taxonomy, or `custom`.
	 */
	type: string;
	/**
	 * The document it opens, for a link to one.
	 */
	postType?: string;
	postId?: number;
	url?: string;
	children: SiteTreeItem[];
}

const parsed = new WeakMap< DocumentRecord, TreeBlock[] >();

function normalizeBlocks( blocks: ReturnType< typeof parse > ): TreeBlock[] {
	return blocks
		.filter( ( { blockName } ) => !! blockName )
		.map( ( { blockName, attrs, innerBlocks } ) => ( {
			name: blockName as string,
			attributes: attrs ?? {},
			innerBlocks: normalizeBlocks( innerBlocks ),
		} ) );
}

/**
 * Returns a document's blocks, with the edits made to them.
 *
 * The serialized content is read without the block types, which the editor
 * may not have registered yet. A record is replaced when it changes, so each
 * is only parsed once.
 *
 * @param record The document's record.
 * @return Its blocks.
 */
export function getDocumentBlocks( record: DocumentRecord ): TreeBlock[] {
	if ( record.blocks ) {
		return record.blocks;
	}
	if ( ! parsed.has( record ) ) {
		const content =
			typeof record.content === 'string'
				? record.content
				: ( record.content as { raw?: string } | undefined )?.raw;
		parsed.set( record, normalizeBlocks( parse( content ?? '' ) ) );
	}
	return parsed.get( record )!;
}

/**
 * Finds every block of one type, in the order they are in the document. It
 * looks into the synced patterns the document uses, and not inside the blocks
 * it finds.
 *
 * @param blocks      The blocks to look through.
 * @param name        The name of the block type.
 * @param getDocument Gives a document's record.
 * @param seen        The patterns that were entered, since a pattern can be
 *                    made to hold itself.
 * @return The blocks found.
 */
function findBlocks(
	blocks: TreeBlock[],
	name: string,
	getDocument: GetDocument,
	seen: unknown[] = []
): TreeBlock[] {
	return blocks.flatMap( ( block ) => {
		if ( block.name === name ) {
			return [ block ];
		}
		const { ref } = block.attributes;
		if ( block.name === 'core/block' && ref && ! seen.includes( ref ) ) {
			const pattern = getDocument( 'wp_block', ref );
			return pattern
				? findBlocks( getDocumentBlocks( pattern ), name, getDocument, [
						...seen,
						ref,
					] )
				: [];
		}
		return findBlocks( block.innerBlocks, name, getDocument, seen );
	} );
}

/**
 * Finds the menus in the header a template draws: the Navigation blocks of
 * its header template part. A template that has none may hold its header
 * itself, so its own Navigation blocks are used then.
 *
 * @param template    The template.
 * @param theme       The theme's stylesheet, which a template part belongs to
 *                    unless it says otherwise.
 * @param getDocument Gives a document's record.
 * @return The Navigation blocks.
 */
export function findHeaderMenus(
	template: DocumentRecord,
	theme: string,
	getDocument: GetDocument
): TreeBlock[] {
	const blocks = getDocumentBlocks( template );
	const headers = findBlocks( blocks, 'core/template-part', getDocument )
		.map( ( { attributes } ) => ( {
			attributes,
			record: attributes.slug
				? getDocument(
						'wp_template_part',
						`${ attributes.theme ?? theme }//${ attributes.slug }`
					)
				: undefined,
		} ) )
		.filter(
			( { attributes, record } ) =>
				record?.area === 'header' || attributes.tagName === 'header'
		);
	if ( ! headers.length ) {
		return findBlocks( blocks, 'core/navigation', getDocument );
	}
	return headers.flatMap( ( { record } ) =>
		record
			? findBlocks(
					getDocumentBlocks( record ),
					'core/navigation',
					getDocument
				)
			: []
	);
}

/**
 * Lists the pages a Page List shows: the published ones, as a tree by parent,
 * in the order the site gives them.
 *
 * @param pages  The site's pages.
 * @param parent The page whose children are listed, or 0 for every page.
 * @param key    The key of the list they are in.
 * @param seen   The pages above these, which guards against a loop.
 * @return The pages.
 */
function getPageItems(
	pages: PageRecord[],
	parent: number,
	key: string,
	seen: number[] = []
): SiteTreeItem[] {
	const titleOf = ( { title }: PageRecord ) =>
		title?.rendered || title?.raw || '';
	return pages
		.filter(
			( page ) =>
				page.status === 'publish' &&
				( page.parent ?? 0 ) === parent &&
				! seen.includes( page.id )
		)
		.sort(
			( a, b ) =>
				( a.menu_order ?? 0 ) - ( b.menu_order ?? 0 ) ||
				titleOf( a ).localeCompare( titleOf( b ) )
		)
		.map( ( page ) => ( {
			key: `${ key }/page-${ page.id }`,
			label: titleOf( page ),
			type: 'page',
			postType: 'page',
			postId: page.id,
			children: getPageItems(
				pages,
				page.id,
				`${ key }/page-${ page.id }`,
				[ ...seen, page.id ]
			),
		} ) );
}

/**
 * Reads the places a menu's blocks lead to. A block that leads nowhere, such
 * as a search form or the site's logo, is left out, and so is a Home link:
 * the homepage is where the whole tree starts.
 *
 * @param blocks The menu's blocks.
 * @param pages  The site's pages, for a Page List.
 * @param key    The key of what holds the blocks.
 * @return The places, as a tree.
 */
export function getMenuItems(
	blocks: TreeBlock[],
	pages: PageRecord[],
	key: string
): SiteTreeItem[] {
	return blocks.flatMap( ( block, index ) => {
		const blockKey = `${ key }/${ index }`;
		const { attributes, innerBlocks } = block;
		switch ( block.name ) {
			case 'core/navigation-link':
			case 'core/navigation-submenu': {
				const { label, type, kind, id, url } = attributes;
				const postId = Number( id );
				// A link made before it said its kind is to a post type when
				// it is to a page or a post.
				const isDocument =
					postId > 0 &&
					( kind === 'post-type' ||
						( ! kind && [ 'page', 'post' ].includes( type ) ) );
				return [
					{
						key: blockKey,
						label: String( label ?? '' ),
						type: type || 'custom',
						...( isDocument && {
							postType: type || 'page',
							postId,
						} ),
						url: typeof url === 'string' ? url : undefined,
						children: getMenuItems( innerBlocks, pages, blockKey ),
					},
				];
			}
			case 'core/page-list':
				return getPageItems(
					pages,
					Number( attributes.parentPageID ) || 0,
					blockKey
				);
			default:
				return getMenuItems( innerBlocks, pages, blockKey );
		}
	} );
}

/**
 * Reads where the header of the site leads: the places in the menus of the
 * header its homepage has.
 *
 * @param site                   What to read.
 * @param site.templateId        The template that draws the homepage.
 * @param site.theme             The theme's stylesheet.
 * @param site.pages             The site's pages.
 * @param site.getDocument       Gives a document's record.
 * @param site.getFallbackMenuId Gives the menu a Navigation block shows when
 *                               none was chosen for it.
 * @return The places, as a tree.
 */
export function getHeaderItems( {
	templateId,
	theme,
	pages,
	getDocument,
	getFallbackMenuId,
}: {
	templateId: string;
	theme: string;
	pages: PageRecord[];
	getDocument: GetDocument;
	getFallbackMenuId: () => number | undefined;
} ): SiteTreeItem[] {
	const template = getDocument( 'wp_template', templateId );
	if ( ! template ) {
		return [];
	}
	return findHeaderMenus( template, theme, getDocument ).flatMap(
		( { attributes, innerBlocks }, index ) => {
			const key = `menu-${ index }`;
			// A block that has no menu chosen may hold its links itself.
			if ( ! attributes.ref && innerBlocks.length ) {
				return getMenuItems( innerBlocks, pages, key );
			}
			const menuId = attributes.ref ?? getFallbackMenuId();
			const menu = menuId && getDocument( 'wp_navigation', menuId );
			return menu
				? getMenuItems( getDocumentBlocks( menu ), pages, key )
				: [];
		}
	);
}
