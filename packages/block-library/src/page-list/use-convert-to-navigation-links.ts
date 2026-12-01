import { createBlock, type Block } from '@wordpress/blocks';
import { useDispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { buildNavigationLinkEntityBinding } from '../navigation-link/shared';

/**
 * A page, as the Page List block fetches it.
 */
type Page = {
	id: number;
	title?: { rendered?: string };
	link?: string;
	type?: string;
	parent?: number;
};

/**
 * A page's link, or a placeholder holding the links of a parent page that
 * hasn't been reached yet.
 */
type LinkOrPlaceholder = Pick< Block, 'innerBlocks' > & Partial< Block >;

/**
 * Converts an array of pages into a nested array of navigation link blocks.
 *
 * @param pages An array of pages.
 *
 * @return The top-level navigation link blocks (`navigationLinks`), and every
 *         link by page ID (`linkMap`), including pages whose parent isn't
 *         among the pages.
 */
function createNavigationLinks( pages: Page[] = [] ) {
	const POST_TYPE_KIND = 'post-type';
	const linkMap: Record< number, LinkOrPlaceholder > = {};
	const navigationLinks: Block[] = [];
	pages.forEach( ( { id, title, link: url, type, parent } ) => {
		// See if a placeholder exists. This is created if children appear before parents in list.
		const innerBlocks = linkMap[ id ]?.innerBlocks ?? [];
		const link = createBlock(
			'core/navigation-link',
			{
				id,
				label:
					// translators: displayed when a page has an empty title.
					title?.rendered?.trim()
						? title.rendered
						: __( '(no title)' ),
				url,
				type,
				kind: POST_TYPE_KIND,
				metadata: {
					bindings:
						buildNavigationLinkEntityBinding( POST_TYPE_KIND ),
				},
			},
			innerBlocks
		);
		linkMap[ id ] = link;

		if ( ! parent ) {
			navigationLinks.push( link );
		} else {
			if ( ! linkMap[ parent ] ) {
				// Use a placeholder if the child appears before parent in list.
				linkMap[ parent ] = { innerBlocks: [] };
			}
			linkMap[ parent ].innerBlocks.push( link );
		}
	} );

	return { navigationLinks, linkMap };
}

export function convertToNavigationLinks(
	pages: Page[] = [],
	parentPageID: number | null = null
): Block[] {
	const { navigationLinks: topLevelLinks, linkMap } =
		createNavigationLinks( pages );
	let navigationLinks = topLevelLinks;

	// If a parent page ID is provided, only return the children of that page.
	// Look it up by ID, since it may sit under a page that isn't among the
	// pages (one that isn't published).
	if ( parentPageID ) {
		navigationLinks = linkMap[ parentPageID ]?.innerBlocks ?? [];
	}

	// Transform all links with innerBlocks into Submenus. This can't be done
	// sooner because page objects have no information on their children.
	const transformSubmenus = ( listOfLinks: Block[] ) => {
		listOfLinks.forEach( ( block, index, listOfLinksArray ) => {
			const { attributes, innerBlocks } = block;
			if ( innerBlocks.length !== 0 ) {
				transformSubmenus( innerBlocks );
				const transformedBlock = createBlock(
					'core/navigation-submenu',
					attributes,
					innerBlocks
				);
				listOfLinksArray[ index ] = transformedBlock;
			}
		} );
	};

	transformSubmenus( navigationLinks );
	return navigationLinks;
}

export function useConvertToNavigationLinks( {
	clientId,
	pages,
	parentClientId,
	parentPageID,
}: {
	clientId: string;
	pages: Page[];
	parentClientId: string;
	parentPageID?: number | null;
} ) {
	const { replaceBlock, selectBlock } = useDispatch( blockEditorStore );

	return () => {
		const navigationLinks = convertToNavigationLinks( pages, parentPageID );

		// Replace the Page List block with the Navigation Links.
		replaceBlock( clientId, navigationLinks );

		// Select the Navigation block to reveal the changes.
		selectBlock( parentClientId );
	};
}
