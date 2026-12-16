import clsx from 'clsx';
import type { CSSProperties, KeyboardEvent } from 'react';
import { BlockContextProvider, BlockPreview } from '@wordpress/block-editor';
import { parse } from '@wordpress/blocks';
import { Icon as WCIcon } from '@wordpress/components';
import { useReducedMotion } from '@wordpress/compose';
import { store as coreStore } from '@wordpress/core-data';
import { useRegistry, useSelect } from '@wordpress/data';
import { DataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import type { Field, View } from '@wordpress/dataviews';
import { __unstableStripHTML as stripHTML } from '@wordpress/dom';
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { Spinner } from '@wordpress/ui';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import type { DocumentReference } from '../editor-interface/rail';
import { placeInColumn, whenItHasHeight } from './masonry';
import {
	getCanvas,
	getOpenDocument,
	hideCanvas,
	releaseCanvas,
	revealCanvas,
	whenDocumentIsOpen,
	zoomIn,
	zoomOut,
} from './transition';

type Group = 'recent' | 'post' | 'page' | 'pattern' | 'template';

/**
 * The order the groups are listed in.
 */
const GROUPS: Group[] = [ 'recent', 'post', 'page', 'pattern', 'template' ];

/**
 * How many documents the first group holds, the open one included.
 */
const MAX_RECENT_DOCUMENTS = 6;

/**
 * Posts and pages are read a hundred at a time, which is as many as one
 * request returns, the latest to change first.
 */
const CONTENT_QUERY = {
	per_page: 100,
	orderby: 'modified',
	order: 'desc',
	status: [ 'publish', 'future', 'draft', 'pending', 'private' ],
};

/**
 * Patterns, template parts and templates are read whole, as the lists of
 * them are.
 */
const ALL_QUERY = { per_page: -1 };

const SOURCES: {
	postType: string;
	group: Group;
	query: Record< string, unknown >;
}[] = [
	{ postType: 'post', group: 'post', query: CONTENT_QUERY },
	{ postType: 'page', group: 'page', query: CONTENT_QUERY },
	{ postType: 'wp_block', group: 'pattern', query: ALL_QUERY },
	{ postType: 'wp_template_part', group: 'pattern', query: ALL_QUERY },
	{ postType: 'wp_template', group: 'template', query: ALL_QUERY },
];

/**
 * Post types that are shown inside a template, as the editor shows them.
 */
const POST_TYPES_WITH_TEMPLATE = [ 'post', 'page' ];

const NO_POST_CONTEXT = { postType: undefined, postId: undefined };

/**
 * A record as the REST API returns it, or as it is being edited. It comes
 * from the server, so no field is taken for granted.
 */
interface DocumentRecord {
	id?: string | number;
	title?: { rendered?: string; raw?: string } | string;
	content?: { raw?: string } | string | ( ( ...args: any[] ) => string );
	blocks?: any[];
	area?: string;
}

interface DocumentItem extends DocumentReference {
	key: string;
	title: string;
	group: Group;
	/**
	 * The area of a template part, which decides its icon.
	 */
	area?: string;
}

function getDocumentKey( { postType, id }: DocumentReference ) {
	return `${ postType }:${ id }`;
}

function getTitle( record: DocumentRecord ) {
	const title = record.title;
	const text =
		typeof title === 'string' ? title : title?.rendered || title?.raw;
	return (
		( typeof text === 'string' && decodeEntities( stripHTML( text ) ) ) ||
		__( 'No title' )
	);
}

/**
 * An empty map, for before the documents are known.
 */
const NO_COLUMNS = new Map< string, number >();

/**
 * What a preview needs from the list it is in: the width documents are laid
 * out at, the column each of them goes in, and a way to say which element
 * previews which document.
 */
const PreviewsContext = createContext< {
	viewportWidth: number;
	scroller: HTMLElement | null;
	columns: Map< string, number >;
	register: ( key: string, element: HTMLElement | null ) => void;
} >( {
	viewportWidth: 1200,
	scroller: null,
	columns: NO_COLUMNS,
	register: () => {},
} );

/**
 * Reads all of the site's documents: the open one and the ones edited most
 * recently first, then the rest by what they are.
 *
 * @param current The open document, which the list starts with.
 * @param recent  The documents edited most recently, the latest first.
 * @return The documents, and whether they are still being read.
 */
function useDocuments(
	current: DocumentReference | undefined,
	recent: DocumentReference[]
) {
	// Each list is one the store hands back unchanged until its data
	// changes, so what is built from them is only rebuilt when it has to be.
	const { lists, isLoading } = useSelect( ( select ) => {
		const { getEntityRecords, hasFinishedResolution } = select( coreStore );
		const [ posts, pages, patterns, templateParts, templates ] =
			SOURCES.map(
				( { postType, query } ) =>
					getEntityRecords( 'postType', postType, query ) as unknown
			);
		return {
			lists: [ posts, pages, patterns, templateParts, templates ],
			isLoading: SOURCES.some(
				( { postType, query } ) =>
					! hasFinishedResolution( 'getEntityRecords', [
						'postType',
						postType,
						query,
					] )
			),
		};
	}, [] );
	const [ posts, pages, patterns, templateParts, templates ] = lists;

	const listed = useMemo( () => {
		const map = new Map< string, DocumentRecord >();
		[ posts, pages, patterns, templateParts, templates ].forEach(
			( list, index ) => {
				if ( ! Array.isArray( list ) ) {
					return;
				}
				const { postType } = SOURCES[ index ];
				list.forEach( ( record: DocumentRecord | undefined ) => {
					const id = record?.id;
					if (
						record &&
						( typeof id === 'string' || typeof id === 'number' )
					) {
						map.set( getDocumentKey( { postType, id } ), record );
					}
				} );
			}
		);
		return map;
	}, [ posts, pages, patterns, templateParts, templates ] );

	const first = useMemo( () => {
		const documents: DocumentReference[] = [];
		const keys = new Set< string >();
		[ current, ...recent ].forEach( ( document ) => {
			if ( ! document || documents.length === MAX_RECENT_DOCUMENTS ) {
				return;
			}
			const key = getDocumentKey( document );
			if ( ! keys.has( key ) ) {
				keys.add( key );
				documents.push( document );
			}
		} );
		return documents;
	}, [ current, recent ] );

	// The open document is in the editor, which has its record. The others
	// are read if no list has them: a menu, or a post past the first hundred.
	const firstRecords = useSelect(
		( select ) =>
			first.map( ( document, index ) => {
				const { getEditedEntityRecord, getEntityRecord } =
					select( coreStore );
				if ( index === 0 && document === current ) {
					return getEditedEntityRecord(
						'postType',
						document.postType,
						document.id
					) as DocumentRecord | undefined;
				}
				return (
					listed.get( getDocumentKey( document ) ) ??
					( getEntityRecord(
						'postType',
						document.postType,
						document.id
					) as DocumentRecord | undefined )
				);
			} ),
		[ first, current, listed ]
	);

	const documents = useMemo( () => {
		const items: DocumentItem[] = [];
		const keys = new Set< string >();
		const add = (
			postType: string,
			record: DocumentRecord | undefined,
			group: Group
		) => {
			const id = record?.id;
			if (
				! record ||
				( typeof id !== 'string' && typeof id !== 'number' )
			) {
				return;
			}
			const key = getDocumentKey( { postType, id } );
			if ( keys.has( key ) ) {
				return;
			}
			keys.add( key );
			items.push( {
				key,
				postType,
				id,
				title: getTitle( record ),
				group,
				area: typeof record.area === 'string' ? record.area : undefined,
			} );
		};
		first.forEach( ( { postType }, index ) =>
			add( postType, firstRecords[ index ], 'recent' )
		);
		[ posts, pages, patterns, templateParts, templates ].forEach(
			( list, index ) => {
				if ( Array.isArray( list ) ) {
					const { postType, group } = SOURCES[ index ];
					list.forEach( ( record ) =>
						add( postType, record, group )
					);
				}
			}
		);
		return items;
	}, [
		first,
		firstRecords,
		posts,
		pages,
		patterns,
		templateParts,
		templates,
	] );

	return { documents, isLoading };
}

/**
 * Whether an element has come close to what its scroller shows. Once it has,
 * it stays so: a preview that was drawn is kept.
 *
 * @param element  The element.
 * @param scroller The element it scrolls in.
 * @return Whether it has.
 */
function useHasComeClose(
	element: HTMLElement | null,
	scroller: HTMLElement | null
) {
	const [ hasComeClose, setHasComeClose ] = useState( false );
	useEffect( () => {
		if ( ! element || hasComeClose ) {
			return;
		}
		const observer = new window.IntersectionObserver(
			( entries ) => {
				if ( entries.some( ( entry ) => entry.isIntersecting ) ) {
					setHasComeClose( true );
				}
			},
			{ root: scroller, rootMargin: '50% 0px' }
		);
		observer.observe( element );
		return () => observer.disconnect();
	}, [ element, scroller, hasComeClose ] );
	return hasComeClose;
}

/**
 * Parses a record's blocks, unless it is being edited, which has them.
 *
 * @param record The record.
 * @return The blocks.
 */
function useBlocks( record: DocumentRecord | undefined ) {
	const blocks = record?.blocks;
	const content = record?.content;
	return useMemo( () => {
		if ( Array.isArray( blocks ) ) {
			return blocks;
		}
		const raw = typeof content === 'object' ? content?.raw : content;
		return typeof raw === 'string' ? parse( raw ) : [];
	}, [ blocks, content ] );
}

/**
 * A document as the editor shows it, with the styles being edited: a post or
 * a page inside its template, anything else on its own.
 *
 * @param props          Component props.
 * @param props.document The document.
 */
function DocumentBlocks( { document }: { document: DocumentReference } ) {
	const { postType, id } = document;
	const { viewportWidth } = useContext( PreviewsContext );
	const { record, template } = useSelect(
		( select ) => {
			const { getEditedEntityRecord } = select( coreStore );
			const { getTemplateId } = unlock( select( coreStore ) );
			const templateId = POST_TYPES_WITH_TEMPLATE.includes( postType )
				? getTemplateId( postType, id )
				: undefined;
			return {
				record: getEditedEntityRecord( 'postType', postType, id ) as
					DocumentRecord | undefined,
				template: templateId
					? ( getEditedEntityRecord(
							'postType',
							'wp_template',
							templateId
						) as DocumentRecord | undefined )
					: undefined,
			};
		},
		[ postType, id ]
	);
	const blocks = useBlocks( template ?? record );
	// A template shows the post it is drawn around. Anything else is not
	// about a post, the one open in the editor least of all.
	const context = useMemo(
		() => ( template ? { postType, postId: id } : NO_POST_CONTEXT ),
		[ template, postType, id ]
	);

	if ( ! blocks.length ) {
		return null;
	}

	return (
		<BlockContextProvider value={ context }>
			<BlockPreview.Async>
				<BlockPreview
					blocks={ blocks }
					viewportWidth={ viewportWidth }
				/>
			</BlockPreview.Async>
		</BlockContextProvider>
	);
}

/**
 * A document's preview in the list. It is as tall as the document, up to a
 * couple of screens of it, so the documents tell apart by their shape, and
 * as tall as the area before it is drawn.
 *
 * @param props      Component props.
 * @param props.item The document.
 */
function PreviewField( { item }: { item: DocumentItem } ) {
	const { scroller, columns, register } = useContext( PreviewsContext );
	const [ element, setElement ] = useState< HTMLElement | null >( null );
	const ref = useCallback(
		( node: HTMLDivElement | null ) => {
			setElement( node );
			register( item.key, node );
		},
		[ item.key, register ]
	);
	// A site has more documents than are worth drawing at once.
	const hasComeClose = useHasComeClose( element, scroller );

	const [ blocks, setBlocks ] = useState< HTMLElement | null >( null );
	const [ isDrawn, setIsDrawn ] = useState( false );
	useEffect( () => {
		if ( blocks && ! isDrawn ) {
			return whenItHasHeight( blocks, () => setIsDrawn( true ) );
		}
		return undefined;
	}, [ blocks, isDrawn ] );

	// Documents go from one column to the other, in the order they are
	// listed, and each column packs its own.
	const column = columns.get( item.key ) ?? 1;
	useLayoutEffect( () => {
		if ( element ) {
			return placeInColumn( element, column );
		}
		return undefined;
	}, [ element, column ] );

	return (
		<div
			ref={ ref }
			className={ clsx( 'editor-document-previews__preview', {
				'is-drawn': isDrawn,
			} ) }
		>
			{ hasComeClose && (
				<div ref={ setBlocks }>
					<DocumentBlocks document={ item } />
				</div>
			) }
		</div>
	);
}

function TitleField( { item }: { item: DocumentItem } ) {
	const icon = useSelect(
		( select ) =>
			unlock( select( editorStore ) ).getPostIcon( item.postType, {
				area: item.area,
			} ),
		[ item.postType, item.area ]
	);
	return (
		<span className="editor-document-previews__title">
			<WCIcon icon={ icon } />
			<span>{ item.title }</span>
		</span>
	);
}

/**
 * All of the site's documents, each previewed with the styles being edited,
 * in place of the one document the editor previews beside Styles.
 *
 * Getting here zooms out: the editor's preview shrinks into the document's
 * place among the others. Choosing a document zooms back in: its preview
 * grows to fill the area, and the editor opens it.
 *
 * @param props                 Component props.
 * @param props.recentDocuments The documents edited most recently, the latest first.
 * @param props.onOpenDocument  Opens a document in the editor.
 * @param props.isClosing       Whether to zoom back into the open document.
 * @param props.onClosing       Called when it starts zooming into a document.
 * @param props.onClosed        Called once it has zoomed into a document.
 */
export default function DocumentPreviews( {
	recentDocuments = [],
	onOpenDocument,
	isClosing,
	onClosing,
	onClosed,
}: {
	recentDocuments?: DocumentReference[];
	onOpenDocument: ( document: DocumentReference ) => void;
	isClosing: boolean;
	onClosing: () => void;
	onClosed: () => void;
} ) {
	const registry = useRegistry();
	const disableMotion = useReducedMotion();
	const layerRef = useRef< HTMLDivElement >( null );
	const [ scroller, setScroller ] = useState< HTMLElement | null >( null );
	const previewsRef = useRef( new Map< string, HTMLElement >() );
	const register = useCallback(
		( key: string, element: HTMLElement | null ) => {
			if ( element ) {
				previewsRef.current.set( key, element );
			} else {
				previewsRef.current.delete( key );
			}
		},
		[]
	);

	// The document that was open when zooming out stays first, and the ones
	// after it stay where they are, whatever is opened or edited meanwhile.
	const [ opened ] = useState( () => ( {
		current: getOpenDocument( registry ),
		recent: recentDocuments,
	} ) );
	const { documents, isLoading } = useDocuments(
		opened.current,
		opened.recent
	);

	// Each preview is the area in small: as wide and as tall in proportion,
	// with the document laid out at the area's width.
	const [ area, setArea ] = useState< {
		width: number;
		height: number;
	} | null >( null );
	useLayoutEffect( () => {
		const layer = layerRef.current;
		if ( ! layer ) {
			return;
		}
		setScroller( layer );
		const measure = () =>
			setArea( ( previous ) =>
				previous?.width === layer.clientWidth &&
				previous?.height === layer.clientHeight
					? previous
					: { width: layer.clientWidth, height: layer.clientHeight }
			);
		measure();
		const observer = new window.ResizeObserver( measure );
		observer.observe( layer );
		return () => observer.disconnect();
	}, [] );

	const fields = useMemo( (): Field< DocumentItem >[] => {
		const labels: Record< Group, string > = {
			recent: __( 'Recently edited' ),
			post: __( 'Posts' ),
			page: __( 'Pages' ),
			pattern: __( 'Patterns' ),
			template: __( 'Templates' ),
		};
		const order = GROUPS.map( ( group ) => labels[ group ] );
		return [
			{
				id: 'preview',
				type: 'media',
				label: __( 'Preview' ),
				render: PreviewField,
				enableSorting: false,
				enableHiding: false,
				filterBy: false,
			},
			{
				id: 'title',
				label: __( 'Title' ),
				getValue: ( { item } ) => item.title,
				render: TitleField,
				enableGlobalSearch: true,
				enableHiding: false,
				filterBy: false,
			},
			{
				id: 'group',
				label: __( 'Group' ),
				getValue: ( { item } ) => labels[ item.group ],
				// Groups are listed in an order of their own.
				sort: ( a: string, b: string, direction ) => {
					const difference = order.indexOf( a ) - order.indexOf( b );
					return direction === 'asc' ? difference : -difference;
				},
				enableHiding: false,
				filterBy: false,
			},
		];
	}, [] );

	const [ view, setView ] = useState< View >( {
		type: 'grid',
		search: '',
		page: 1,
		perPage: 50,
		titleField: 'title',
		mediaField: 'preview',
		fields: [],
		groupBy: {
			field: 'group',
			direction: 'asc',
			showLabel: false,
			isCollapsible: true,
		},
		layout: {},
	} );
	// Two columns, whatever the width: previews at least as wide as two in
	// five of the room there is leave room for two of them, and not three.
	const shownView = useMemo( (): View => {
		if ( view.type !== 'grid' || ! area ) {
			return view;
		}
		return {
			...view,
			layout: {
				...view.layout,
				previewSize: Math.max( 1, Math.floor( area.width / 2.5 ) - 38 ),
			},
		};
	}, [ view, area ] );
	const { data: shownDocuments, paginationInfo } = useMemo(
		() => filterSortAndPaginate( documents, shownView, fields ),
		[ documents, shownView, fields ]
	);

	// Back in the editor, the preview is hidden behind the documents. It
	// returns when zooming back in, or when the documents are left some
	// other way.
	useLayoutEffect( () => {
		const canvas = getCanvas( layerRef.current );
		return () => releaseCanvas( canvas );
	}, [] );

	const phaseRef = useRef< 'idle' | 'out' | 'in' >( 'idle' );
	// Says that zooming out got there, to what waited for it.
	const [ hasArrived, setHasArrived ] = useState( false );

	// Zoom out, once: the editor's preview shrinks into the place of the
	// document it shows, while the others appear around it.
	const hasZoomedOutRef = useRef( false );
	const openedKey = opened.current
		? getDocumentKey( opened.current )
		: undefined;
	useLayoutEffect( () => {
		const layer = layerRef.current;
		if ( ! area || ! layer || hasZoomedOutRef.current ) {
			return;
		}
		hasZoomedOutRef.current = true;
		const canvas = getCanvas( layer );
		if ( ! canvas ) {
			return;
		}
		const target = openedKey
			? previewsRef.current.get( openedKey )
			: undefined;
		if ( disableMotion || ! target ) {
			hideCanvas( canvas );
			return;
		}
		phaseRef.current = 'out';
		zoomOut( canvas, layer, target ).then( () => {
			phaseRef.current = 'idle';
			setHasArrived( true );
		} );
	}, [ area, openedKey, disableMotion ] );

	// Zoom in: a document's preview grows to fill the area while the editor
	// opens the document, then gives way to the editor's.
	const zoomInto = useCallback(
		( document: DocumentReference ) => {
			const layer = layerRef.current;
			if ( phaseRef.current !== 'idle' || ! layer ) {
				return;
			}
			phaseRef.current = 'in';
			onClosing();
			const key = getDocumentKey( document );
			const open = getOpenDocument( registry );
			const isOpen = !! open && key === getDocumentKey( open );
			if ( ! isOpen ) {
				onOpenDocument( document );
			}
			const opening = isOpen
				? Promise.resolve()
				: whenDocumentIsOpen( registry, document );
			const preview = previewsRef.current.get( key )?.parentElement;
			const growing =
				preview && ! disableMotion
					? zoomIn( preview, layer )
					: Promise.resolve();
			Promise.all( [ growing, opening ] )
				.then( () => revealCanvas( layer, ! disableMotion ) )
				.then( onClosed );
		},
		[ registry, disableMotion, onOpenDocument, onClosing, onClosed ]
	);

	// Back into the document that is open, when asked to close without one
	// being chosen.
	const zoomIntoOpenDocument = useCallback( () => {
		const open = getOpenDocument( registry );
		if ( ! open ) {
			onClosed();
			return;
		}
		previewsRef.current
			.get( getDocumentKey( open ) )
			?.scrollIntoView( { block: 'nearest' } );
		zoomInto( open );
	}, [ registry, zoomInto, onClosed ] );
	useEffect( () => {
		// Asked while zooming out, it waits to get there. While zooming in,
		// it is on its way.
		if ( isClosing && phaseRef.current === 'idle' ) {
			zoomIntoOpenDocument();
		}
	}, [ isClosing, hasArrived, zoomIntoOpenDocument ] );

	// Within a group, documents alternate between the two columns.
	const columns = useMemo( () => {
		const map = new Map< string, number >();
		const counts = new Map< Group, number >();
		shownDocuments.forEach( ( { key, group } ) => {
			const count = counts.get( group ) ?? 0;
			counts.set( group, count + 1 );
			map.set( key, ( count % 2 ) + 1 );
		} );
		return map;
	}, [ shownDocuments ] );

	const context = useMemo(
		() => ( {
			viewportWidth: area?.width || 1200,
			scroller,
			columns,
			register,
		} ),
		[ area?.width, scroller, columns, register ]
	);

	return (
		// eslint-disable-next-line jsx-a11y/no-static-element-interactions
		<div
			ref={ layerRef }
			className="editor-document-previews"
			style={
				area
					? ( {
							'--editor-document-previews-aspect-ratio': `${ area.width } / ${ area.height }`,
							'--editor-document-previews-screen': `${ area.height / area.width }`,
						} as CSSProperties )
					: undefined
			}
			onKeyDown={ ( event: KeyboardEvent ) => {
				if ( event.key === 'Escape' && ! event.defaultPrevented ) {
					event.preventDefault();
					event.stopPropagation();
					zoomIntoOpenDocument();
				}
			} }
		>
			<div
				className="editor-document-previews__region"
				role="region"
				aria-label={ __( 'All documents' ) }
			>
				{ area && (
					<PreviewsContext.Provider value={ context }>
						<DataViews
							data={ shownDocuments }
							fields={ fields }
							view={ shownView }
							onChangeView={ setView }
							getItemId={ ( item ) => item.key }
							paginationInfo={ paginationInfo }
							defaultLayouts={ { grid: {} } }
							onClickItem={ zoomInto }
						>
							<div className="editor-document-previews__search">
								<DataViews.Search
									label={ __( 'Search documents' ) }
								/>
							</div>
							<DataViews.Layout />
							{ isLoading && (
								<div className="editor-document-previews__loading">
									<Spinner />
								</div>
							) }
							<DataViews.Pagination />
						</DataViews>
					</PreviewsContext.Provider>
				) }
			</div>
		</div>
	);
}
