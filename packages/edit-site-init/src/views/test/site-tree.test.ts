import { describe, expect, it } from 'vitest';
import { getHeaderItems } from '../site-tree';
import type { DocumentRecord, PageRecord, SiteTreeItem } from '../site-tree';

const HEADER = '<!-- wp:template-part {"slug":"header"} /-->';

const PAGES: PageRecord[] = [
	{ id: 1, title: { rendered: 'About' }, parent: 0, status: 'publish' },
	{ id: 2, title: { rendered: 'Team' }, parent: 1, status: 'publish' },
	{
		id: 3,
		title: { rendered: 'Contact' },
		parent: 0,
		status: 'publish',
		menu_order: -1,
	},
	{ id: 4, title: { rendered: 'Secret' }, parent: 0, status: 'draft' },
];

const part = ( content: string, area = 'header' ) => ( {
	id: 'part',
	area,
	content,
} );

function read(
	documents: Record< string, DocumentRecord >,
	fallbackMenuId?: number
) {
	return getHeaderItems( {
		templateId: 'theme//index',
		theme: 'theme',
		pages: PAGES,
		getDocument: ( postType, id ) => documents[ `${ postType }/${ id }` ],
		getFallbackMenuId: () => fallbackMenuId,
	} );
}

// Labels alone, with the ones under each in an array after it.
const outline = ( items: SiteTreeItem[] ): unknown[] =>
	items.flatMap( ( { label, children } ) =>
		children.length ? [ label, outline( children ) ] : [ label ]
	);

describe( 'getHeaderItems', () => {
	it( 'reads the menu of the header, and not the footer', () => {
		const items = read( {
			'wp_template/theme//index': {
				id: 'theme//index',
				content: `<!-- wp:group --><div>${ HEADER }</div><!-- /wp:group --><!-- wp:template-part {"slug":"footer"} /-->`,
			},
			'wp_template_part/theme//header': part(
				'<!-- wp:group --><div><!-- wp:navigation {"ref":7} /--></div><!-- /wp:group -->'
			),
			'wp_template_part/theme//footer': part(
				'<!-- wp:navigation {"ref":8} /-->',
				'footer'
			),
			'wp_navigation/7': {
				id: 7,
				content:
					'<!-- wp:home-link /--><!-- wp:navigation-submenu {"label":"Shop","url":"/shop"} --><!-- wp:navigation-link {"label":"Shoes","type":"page","kind":"post-type","id":9} /--><!-- /wp:navigation-submenu --><!-- wp:search /-->',
			},
			'wp_navigation/8': {
				id: 8,
				content: '<!-- wp:navigation-link {"label":"Legal"} /-->',
			},
		} );

		expect( outline( items ) ).toEqual( [ 'Shop', [ 'Shoes' ] ] );
		expect( items[ 0 ] ).not.toHaveProperty( 'postId' );
		expect( items[ 0 ].children[ 0 ] ).toMatchObject( {
			postType: 'page',
			postId: 9,
		} );
	} );

	it( 'lists published pages by parent and order for a Page List', () => {
		const items = read(
			{
				'wp_template/theme//index': {
					id: 'theme//index',
					content: HEADER,
				},
				'wp_template_part/theme//header': part(
					'<!-- wp:navigation /-->'
				),
				'wp_navigation/5': { id: 5, content: '<!-- wp:page-list /-->' },
			},
			5
		);

		expect( outline( items ) ).toEqual( [
			'Contact',
			'About',
			[ 'Team' ],
		] );
	} );

	it( 'prefers the edited blocks of a menu to its saved content', () => {
		const items = read( {
			'wp_template/theme//index': {
				id: 'theme//index',
				content: '<!-- wp:navigation {"ref":7} /-->',
			},
			'wp_navigation/7': {
				id: 7,
				content: '<!-- wp:navigation-link {"label":"Old"} /-->',
				blocks: [
					{
						name: 'core/navigation-link',
						attributes: { label: 'New' },
						innerBlocks: [],
					},
				],
			},
		} );

		expect( outline( items ) ).toEqual( [ 'New' ] );
	} );

	it( 'reads a menu in a synced pattern, even one that holds itself', () => {
		const items = read( {
			'wp_template/theme//index': {
				id: 'theme//index',
				content: HEADER,
			},
			'wp_template_part/theme//header': part(
				'<!-- wp:block {"ref":3} /-->'
			),
			'wp_block/3': {
				id: 3,
				content:
					'<!-- wp:block {"ref":3} /--><!-- wp:navigation --><!-- wp:navigation-link {"label":"Inline"} /--><!-- /wp:navigation -->',
			},
		} );

		expect( outline( items ) ).toEqual( [ 'Inline' ] );
	} );
} );
