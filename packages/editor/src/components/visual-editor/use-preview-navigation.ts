import { store as blockEditorStore } from '@wordpress/block-editor';
import { useRefEffect } from '@wordpress/compose';
import { store as coreStore } from '@wordpress/core-data';
import { useRegistry } from '@wordpress/data';
import { focus } from '@wordpress/dom';
import { useLayoutEffect, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { store as editorStore } from '../../store';
import { ATTACHMENT_POST_TYPE, DESIGN_POST_TYPES } from '../../store/constants';

/**
 * A document of the site: a post, a page.
 */
interface DocumentReference {
	postType: string;
	id: string | number;
}

/**
 * How the host opens what a link in the preview leads to.
 */
export interface PreviewNavigation {
	onOpenDocument: ( document: DocumentReference ) => void;
	/**
	 * Opens the site's homepage. Without it, links to the homepage can't
	 * be followed.
	 */
	onOpenHomepage?: () => void;
}

/**
 * Where a link leads, as far as its place in the canvas and its address
 * tell: the homepage, a document, or an address still to be matched with
 * one.
 */
type LinkTarget =
	| { kind: 'homepage' }
	| ( { kind: 'document' } & DocumentReference )
	| { kind: 'url'; url: string };

/**
 * What an address on the site says about the document it leads to.
 */
type Permalink =
	| { kind: 'homepage' }
	| ( { kind: 'document' } & DocumentReference )
	| { kind: 'slug'; slug: string; path: string };

/**
 * The class the canvas has while the pointer is over a link that can't
 * show so itself, because it is drawn in a part of the canvas that is
 * inert.
 */
const OVER_LINK_CLASS = 'is-over-preview-link';

/**
 * The styles of a canvas whose links can be followed. A preview takes
 * pointer events away from everything inside a block: links get them
 * back, and show they can be clicked. The keyboard moves between the
 * links, as in a browser, so a block never shows that it has focus.
 */
export const PREVIEW_NAVIGATION_CSS = `.is-root-container.is-preview-mode .block-editor-block-list__block a{pointer-events:auto;cursor:pointer;}.${ OVER_LINK_CLASS },.${ OVER_LINK_CLASS } *{cursor:pointer;}.is-root-container.is-preview-mode .block-editor-block-list__block.block-editor-block-list__block:focus::after{outline:none;box-shadow:none;}`;

const NOTICE_ID = 'editor-preview-navigation';

/**
 * The blocks whose link leads to the site's homepage.
 */
const HOMEPAGE_LINK_BLOCKS = [
	'core/home-link',
	'core/site-title',
	'core/site-logo',
];

/**
 * The blocks whose link leads to the post they show, which is the post of
 * the Query Loop item they are in.
 */
const POST_LINK_BLOCKS = [
	'core/post-title',
	'core/post-featured-image',
	'core/post-excerpt',
	'core/post-date',
	'core/read-more',
];

function normalizePath( path: string ) {
	let decoded = path;
	try {
		decoded = decodeURIComponent( path );
	} catch {
		// Not percent-encoded as it claims: compared as it is written.
	}
	return decoded.replace( /\/+$/, '' ).toLowerCase();
}

/**
 * Reads what an address says about the document it leads to.
 *
 * Plain permalinks name the document. Pretty ones end in its slug, which
 * is still to be matched with a document whose address this is.
 *
 * @param url  The address, absolute or relative to the site's.
 * @param home The address of the site's homepage.
 * @return What the address leads to, or nothing when it leads away from
 *         the site or to nothing a document is opened for, such as a
 *         search.
 */
export function parsePermalink(
	url: string,
	home: string
): Permalink | undefined {
	let site: URL;
	let link: URL;
	try {
		site = new URL( home );
		link = new URL( url, site );
	} catch {
		return undefined;
	}

	const sitePath = normalizePath( site.pathname );
	const path = normalizePath( link.pathname );
	if (
		link.host !== site.host ||
		( path !== sitePath && ! path.startsWith( `${ sitePath }/` ) )
	) {
		return undefined;
	}

	const pageId = link.searchParams.get( 'page_id' );
	if ( pageId && /^\d+$/.test( pageId ) ) {
		return { kind: 'document', postType: 'page', id: Number( pageId ) };
	}
	const postId = link.searchParams.get( 'p' );
	if ( postId && /^\d+$/.test( postId ) ) {
		return {
			kind: 'document',
			postType: link.searchParams.get( 'post_type' ) || 'post',
			id: Number( postId ),
		};
	}

	if ( path === sitePath ) {
		// With a query, this is a search or an archive.
		return link.search ? undefined : { kind: 'homepage' };
	}

	const slug = path.slice( path.lastIndexOf( '/' ) + 1 );
	return slug ? { kind: 'slug', slug, path } : undefined;
}

function contains( rect: DOMRect, x: number, y: number ) {
	return (
		x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
	);
}

/**
 * Finds the link under the pointer.
 *
 * Some of the canvas is inert, such as all but one of a Query Loop's
 * items, so the pointer reaches the block that holds it instead of its
 * links. The link is then the one drawn where the pointer is.
 *
 * @param event The pointer's event.
 * @return The link, if the pointer is over one.
 */
function getAnchorAt( event: MouseEvent ): Element | undefined {
	const target = event.target as Element;
	const anchor = target.closest?.( 'a' );
	if ( anchor ) {
		return anchor;
	}
	if ( ! target.querySelector?.( '[inert]' ) ) {
		return undefined;
	}
	const { clientX: x, clientY: y } = event;
	return Array.from( target.querySelectorAll( '[inert] a' ) ).find(
		( candidate ) =>
			// A link around an image is only as tall as a line of text.
			[ candidate, ...candidate.querySelectorAll( '*' ) ].some(
				( element ) =>
					Array.from( element.getClientRects() ).some( ( rect ) =>
						contains( rect, x, y )
					)
			)
	);
}

/**
 * Reads the post a Query Loop item shows from its classes, which are the
 * post's own, as on the site.
 *
 * @param element An element in the item.
 * @return The post, when the element is in an item.
 */
function getQueryLoopPost( element: Element ): DocumentReference | undefined {
	const item = element.closest( '.wp-block-post' );
	if ( ! item ) {
		return undefined;
	}
	let id: number | undefined;
	let postType: string | undefined;
	item.classList.forEach( ( name ) => {
		const idMatch = /^post-(\d+)$/.exec( name );
		if ( idMatch ) {
			id = Number( idMatch[ 1 ] );
		}
		const typeMatch = /^type-(.+)$/.exec( name );
		if ( typeMatch ) {
			postType = typeMatch[ 1 ];
		}
	} );
	return id && postType ? { postType, id } : undefined;
}

/**
 * Follows the links of a previewed document: clicking one opens the page
 * or the post it leads to, in the preview's place.
 *
 * The canvas shows the editor's blocks and not the site's markup, so some
 * links have no address, and none can be loaded in the canvas itself. What
 * a link leads to is read from its block where the block knows, and from
 * its address otherwise.
 *
 * @param navigation How the host opens a document. Without it, links are
 *                   left as the canvas has them.
 * @return A ref for the canvas.
 */
export function usePreviewNavigation( navigation?: PreviewNavigation ) {
	const registry = useRegistry();
	const navigationRef = useRef( navigation );
	useLayoutEffect( () => {
		navigationRef.current = navigation;
	} );
	const isEnabled = !! navigation;

	return useRefEffect< HTMLElement >(
		( node ) => {
			if ( ! isEnabled ) {
				return;
			}

			// Only the link clicked last is followed.
			let lastRequest = 0;

			/*
			 * A Page List's item isn't drawn as a block: only the list
			 * that holds it is, with the items in the order of its inner
			 * blocks. The item's place in the list says which page it is.
			 */
			function getPageListPage(
				anchor: Element
			): DocumentReference | undefined {
				const item = anchor.closest( '.wp-block-pages-list__item' );
				const list = item?.parentElement;
				if ( ! item || ! list?.dataset.block ) {
					return undefined;
				}
				const index = Array.from( list.children )
					.filter( ( child ) =>
						child.matches( '.wp-block-pages-list__item' )
					)
					.indexOf( item );
				const { getBlockOrder, getBlockAttributes } =
					registry.select( blockEditorStore );
				const clientId = getBlockOrder( list.dataset.block )[ index ];
				const id = clientId
					? getBlockAttributes( clientId )?.id
					: undefined;
				return typeof id === 'number' || typeof id === 'string'
					? { postType: 'page', id }
					: undefined;
			}

			function getLinkTarget( anchor: Element ): LinkTarget | undefined {
				const block = anchor.closest< HTMLElement >( '[data-block]' );
				const name = block?.dataset.type;
				// Blocks drawn as a preview, as a Query Loop's other items
				// are, aren't the editor's own: these have no attributes.
				const attributes: Record< string, unknown > =
					( block?.dataset.block &&
						registry
							.select( blockEditorStore )
							.getBlockAttributes( block.dataset.block ) ) ||
					{};

				if ( name && HOMEPAGE_LINK_BLOCKS.includes( name ) ) {
					return { kind: 'homepage' };
				}

				if (
					( name === 'core/navigation-link' ||
						name === 'core/navigation-submenu' ) &&
					attributes.kind === 'post-type' &&
					typeof attributes.type === 'string' &&
					attributes.id
				) {
					return {
						kind: 'document',
						postType: attributes.type,
						id: attributes.id as string | number,
					};
				}

				const page = getPageListPage( anchor );
				if ( page ) {
					return { kind: 'document', ...page };
				}

				if ( name && POST_LINK_BLOCKS.includes( name ) ) {
					const post = getQueryLoopPost( anchor );
					if ( post ) {
						return { kind: 'document', ...post };
					}
				}

				// A link the canvas draws without an address, such as a
				// navigation link's, keeps it in its block.
				const href = anchor.getAttribute( 'href' );
				const url =
					href ||
					( typeof attributes.url === 'string'
						? attributes.url
						: undefined );
				return url && ! url.startsWith( '#' )
					? { kind: 'url', url }
					: undefined;
			}

			async function resolve(
				target: LinkTarget
			): Promise< DocumentReference | 'homepage' | undefined > {
				if ( target.kind === 'homepage' ) {
					return 'homepage';
				}

				const { getEntityRecord, getEntityRecords } =
					registry.resolveSelect( coreStore );
				let reference: DocumentReference | undefined;

				if ( target.kind === 'document' ) {
					reference = { postType: target.postType, id: target.id };
				} else {
					const site = ( await getEntityRecord(
						'root',
						'__unstableBase'
					) ) as { home?: unknown } | undefined;
					const permalink =
						typeof site?.home === 'string'
							? parsePermalink( target.url, site.home )
							: undefined;
					if ( ! permalink ) {
						return undefined;
					}
					if ( permalink.kind === 'homepage' ) {
						return 'homepage';
					}
					if ( permalink.kind === 'document' ) {
						reference = {
							postType: permalink.postType,
							id: permalink.id,
						};
					} else {
						// The slug alone doesn't say which document: two
						// can share one, under different parents or as
						// different post types. The address does.
						const postTypes = ( ( await getEntityRecords(
							'root',
							'postType',
							{ per_page: -1 }
						) ) ?? [] ) as { slug: string; viewable?: boolean }[];
						const matches = await Promise.all(
							postTypes
								.filter(
									( { slug, viewable } ) =>
										viewable &&
										slug !== ATTACHMENT_POST_TYPE &&
										! DESIGN_POST_TYPES.includes( slug )
								)
								.map( ( { slug } ) =>
									(
										getEntityRecords( 'postType', slug, {
											slug: permalink.slug,
										} ) as Promise< unknown >
									 ).catch( () => null )
								)
						);
						const record = (
							matches.flat() as (
								| { id: number; type: string; link?: string }
								| null
								| undefined
							)[]
						 ).find( ( candidate ) => {
							if ( typeof candidate?.link !== 'string' ) {
								return false;
							}
							try {
								return (
									normalizePath(
										new URL( candidate.link ).pathname
									) === permalink.path
								);
							} catch {
								return false;
							}
						} );
						return record
							? { postType: record.type, id: record.id }
							: undefined;
					}
				}

				// A link can outlive the document it led to.
				const record = await getEntityRecord(
					'postType',
					reference.postType,
					reference.id
				);
				return record ? reference : undefined;
			}

			function follow( anchor: Element ) {
				const target = getLinkTarget( anchor );
				// A link to a place in this document, or to nowhere.
				if ( ! target ) {
					return;
				}

				const request = ++lastRequest;
				resolve( target )
					.catch( () => undefined )
					.then( ( destination ) => {
						const current = navigationRef.current;
						if ( request !== lastRequest || ! current ) {
							return;
						}

						if ( destination === 'homepage' ) {
							if ( current.onOpenHomepage ) {
								current.onOpenHomepage();
								return;
							}
						} else if ( destination ) {
							const { getCurrentPostType, getCurrentPostId } =
								registry.select( editorStore );
							const isCurrent =
								destination.postType === getCurrentPostType() &&
								String( destination.id ) ===
									String( getCurrentPostId() );
							if ( ! isCurrent ) {
								current.onOpenDocument( destination );
							}
							return;
						}

						registry
							.dispatch( noticesStore )
							.createInfoNotice(
								__(
									'Only links to pages and posts can be followed in the preview.'
								),
								{ type: 'snackbar', id: NOTICE_ID }
							);
					} );
			}

			function onClick( event: MouseEvent ) {
				const anchor = getAnchorAt( event );
				if ( ! anchor ) {
					return;
				}
				// The canvas scrolls to a place in the document itself.
				// Nothing else may load in it.
				if ( ! anchor.getAttribute( 'href' )?.startsWith( '#' ) ) {
					event.preventDefault();
				}
				follow( anchor );
			}

			// The middle button would open the link in a new tab.
			function onAuxClick( event: MouseEvent ) {
				if ( getAnchorAt( event ) ) {
					event.preventDefault();
				}
			}

			// The links that the keyboard can reach: the ones drawn, outside
			// what is inert, that lead somewhere.
			function getAnchors() {
				return Array.from(
					node.querySelectorAll< HTMLElement >( 'a' )
				).filter(
					( anchor ) =>
						! anchor.closest( '[inert]' ) &&
						anchor.getClientRects().length > 0 &&
						( !! anchor.getAttribute( 'href' ) ||
							!! getLinkTarget( anchor ) )
				);
			}

			/*
			 * The keyboard works as it does on a page in a browser. Tab moves
			 * between the links, where the canvas would move between its
			 * blocks, and leaves the canvas after the last of them. The
			 * arrow keys scroll. Enter follows the link that has focus.
			 */
			function onKeyDown( event: KeyboardEvent ) {
				const { key } = event;
				if ( event.defaultPrevented ) {
					return;
				}

				if ( key.startsWith( 'Arrow' ) ) {
					// Kept from the canvas, which would move between blocks.
					event.stopPropagation();
					return;
				}

				if ( key === 'Enter' ) {
					const anchor = ( event.target as Element ).closest?.( 'a' );
					// A link with an address is clicked by the browser.
					if ( anchor && ! anchor.getAttribute( 'href' ) ) {
						event.preventDefault();
						follow( anchor );
					}
					return;
				}

				if (
					key !== 'Tab' ||
					event.altKey ||
					event.ctrlKey ||
					event.metaKey
				) {
					return;
				}
				event.stopPropagation();

				const anchors = getAnchors();
				const active = node.ownerDocument.activeElement;
				const current = active?.closest< HTMLElement >( 'a' );
				const index = current ? anchors.indexOf( current ) : -1;
				let next: HTMLElement | undefined;
				if ( index !== -1 ) {
					next = anchors[ index + ( event.shiftKey ? -1 : 1 ) ];
				} else if ( ! active || active === node ) {
					// Focus is on the canvas, before the first link.
					next = event.shiftKey ? undefined : anchors[ 0 ];
				} else if ( event.shiftKey ) {
					next = anchors.findLast(
						( anchor ) =>
							// eslint-disable-next-line no-bitwise
							active.compareDocumentPosition( anchor ) &
							active.DOCUMENT_POSITION_PRECEDING
					);
				} else {
					next = anchors.find(
						( anchor ) =>
							// eslint-disable-next-line no-bitwise
							active.compareDocumentPosition( anchor ) &
							active.DOCUMENT_POSITION_FOLLOWING
					);
				}

				if ( ! next ) {
					// Past the last link, focus leaves the canvas.
					const frame = node.ownerDocument.defaultView?.frameElement;
					next =
						( frame &&
							( event.shiftKey
								? focus.tabbable.findPrevious( frame )
								: focus.tabbable.findNext( frame ) ) ) ||
						undefined;
				} else if ( ! next.hasAttribute( 'href' ) ) {
					// A link the canvas draws without an address can't take
					// focus on its own.
					next.tabIndex = -1;
				}

				if ( next ) {
					event.preventDefault();
					next.focus();
				}
			}

			// Finding a link in what is inert measures the canvas, so it is
			// done once a frame at most.
			const defaultView = node.ownerDocument.defaultView;
			let frame: number | undefined;
			let lastMove: MouseEvent | undefined;
			function onMouseMove( event: MouseEvent ) {
				lastMove = event;
				frame ??= defaultView?.requestAnimationFrame( () => {
					frame = undefined;
					const target = lastMove?.target as Element | undefined;
					node.classList.toggle(
						OVER_LINK_CLASS,
						!! lastMove &&
							! target?.closest?.( 'a' ) &&
							!! getAnchorAt( lastMove )
					);
				} );
			}

			function onMouseLeave() {
				lastMove = undefined;
				node.classList.remove( OVER_LINK_CLASS );
			}

			node.addEventListener( 'click', onClick );
			node.addEventListener( 'auxclick', onAuxClick );
			node.addEventListener( 'keydown', onKeyDown, true );
			node.addEventListener( 'mousemove', onMouseMove );
			node.addEventListener( 'mouseleave', onMouseLeave );

			return () => {
				// What is still being looked up is no longer followed.
				lastRequest++;
				node.removeEventListener( 'click', onClick );
				node.removeEventListener( 'auxclick', onAuxClick );
				node.removeEventListener( 'keydown', onKeyDown, true );
				node.removeEventListener( 'mousemove', onMouseMove );
				node.removeEventListener( 'mouseleave', onMouseLeave );
				if ( frame !== undefined ) {
					defaultView?.cancelAnimationFrame( frame );
				}
				node.classList.remove( OVER_LINK_CLASS );
			};
		},
		[ isEnabled, registry ]
	);
}
