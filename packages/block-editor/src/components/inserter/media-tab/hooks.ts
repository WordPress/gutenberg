import { useEffect, useState, useRef } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '../../../store';
import { unlock } from '../../../lock-unlock';
import type {
	InserterMediaCategory,
	InserterMediaItem,
	InserterMediaRequest,
	InserterMediaResponse,
} from '../../../store/types';
import { getItemId } from './utils';
import type { MediaItem } from './types';

interface NormalizedFetchResult {
	mediaItems: InserterMediaItem[];
	totalItems?: number;
	totalPages?: number;
}

const EMPTY_MEDIA_LIST: InserterMediaItem[] = [];

/**
 * Normalizes the result of a media category's `fetch`, which may be either a
 * plain array of media items or an `InserterMediaResponse` carrying pagination
 * totals. Sources that don't report totals leave them `undefined`, which is how
 * the panel knows the list doesn't go on.
 *
 * @param result The raw `fetch` result.
 * @return The normalized result.
 */
function normalizeFetchResult(
	result: InserterMediaItem[] | InserterMediaResponse | undefined
): NormalizedFetchResult {
	if ( Array.isArray( result ) ) {
		return { mediaItems: result };
	}
	return {
		mediaItems: result?.mediaItems ?? [],
		totalItems: result?.totalItems,
		totalPages: result?.totalPages,
	};
}

/**
 * Joins the pages of a list into one list. An item that moved to a later page
 * between two requests (something was added to the source meanwhile) is kept
 * where it first shows, so no item is listed twice.
 *
 * @param pages The items of each page, in order.
 * @return The items of every page.
 */
function mergePages( pages: InserterMediaItem[][] ): InserterMediaItem[] {
	const seen = new Set< string >();
	return pages.flat().filter( ( item ) => {
		// The items match `MediaItem`, as its definition explains.
		const id = getItemId( item as MediaItem );
		if ( seen.has( id ) ) {
			return false;
		}
		seen.add( id );
		return true;
	} );
}

/**
 * Fetches media items based on the provided category.
 * Each media category is responsible for providing a `fetch` function.
 *
 * The list is endless: asking for the page after the last one adds its items
 * to the ones already listed, so `mediaList` holds every page up to the one
 * in the query. Anything else that changes in the query starts a new list.
 *
 * @param category   The media category to fetch results for.
 * @param query      The query args to use for the request.
 * @param refreshKey Optional value that, when changed, forces
 *                   a refetch (e.g. after attaching/detaching).
 * @return The media results and paging totals.
 */
export function useMediaResults(
	category: Pick< InserterMediaCategory, 'name' > &
		Partial< Pick< InserterMediaCategory, 'fetch' > >,
	query: Partial< InserterMediaRequest > = {},
	refreshKey?: unknown
): {
	mediaList: InserterMediaItem[];
	isLoading: boolean;
	isLoadingMore: boolean;
	isSwitchingSource: boolean;
	totalItems: number | undefined;
	totalPages: number | undefined;
} {
	const [ mediaList, setMediaList ] = useState< InserterMediaItem[] >();
	// Which source produced the `mediaList`. Lets the return value go empty
	// during render when a different source is asked for, which is a render
	// earlier than the effect below can manage. See the note on the return.
	const [ resolvedSource, setResolvedSource ] = useState< string >();
	const [ totals, setTotals ] = useState<
		Pick< NormalizedFetchResult, 'totalItems' | 'totalPages' >
	>( {} );
	const [ isLoading, setIsLoading ] = useState( false );
	// Whether what is loading is the next page of the list, which leaves the
	// items already listed as they are.
	const [ isLoadingMore, setIsLoadingMore ] = useState( false );
	// We need to keep track of the last request made because
	// multiple request can be fired without knowing the order
	// of resolution, and we need to ensure we are showing
	// the results of the last request.
	// In the future we could use AbortController to cancel previous
	// requests, but we don't for now as it involves adding support
	// for this to `core-data` package.
	const lastRequestRef = useRef< object >( undefined );
	// What is listed: the query without its page.
	const lastListKeyRef = useRef< string >( undefined );
	const lastPageRef = useRef< number >( undefined );
	const lastFetchRef =
		useRef< InserterMediaCategory[ 'fetch' ] >( undefined );
	const lastSourceRef = useRef< string >( undefined );
	// The items of each page listed, in order.
	const pagesRef = useRef< InserterMediaItem[][] >( [] );
	useEffect( () => {
		( async () => {
			const { page: queryPage, ...queryWithoutPage } = query;
			// A missing page compares false.
			const page =
				( queryPage as number ) > 1 ? ( queryPage as number ) : 1;
			const listKey = JSON.stringify( {
				category: category.name,
				...queryWithoutPage,
			} );
			const isSameSource = lastFetchRef.current === category.fetch;
			const isSameList =
				isSameSource && lastListKeyRef.current === listKey;
			const previousPage = lastPageRef.current ?? 0;
			// The list goes on: its next page is asked for.
			const isNextPage = isSameList && page === previousPage + 1;
			// The same pages are asked for again: a manual refresh (a
			// `refreshKey` bump after attach/detach).
			const isRefresh = isSameList && page === previousPage;
			// The list got shorter than the pages listed, e.g. detaching
			// the items of its last page.
			const isFewerPages = isSameList && page < previousPage;

			// Unique token so identical-query refreshes can't apply stale results.
			const request = {};
			lastRequestRef.current = request;
			// Reset paging totals only when the source (category or its `fetch`)
			// changes, so switching to an array-returning source doesn't leave
			// the totals of the previous one behind.
			if ( lastSourceRef.current !== category.name || ! isSameSource ) {
				setTotals( {} );
			}
			lastListKeyRef.current = listKey;
			lastPageRef.current = page;
			lastFetchRef.current = category.fetch;
			lastSourceRef.current = category.name;

			if ( isFewerPages ) {
				// Nothing to fetch: the pages left are listed already.
				pagesRef.current = pagesRef.current.slice( 0, page );
				setMediaList( mergePages( pagesRef.current ) );
				setIsLoading( false );
				setIsLoadingMore( false );
				return;
			}

			setIsLoading( true );
			setIsLoadingMore( isNextPage );
			// Clear the previous results when another list is asked for, but
			// not when the list goes on, nor on a manual refresh, where
			// keeping them lets the panel dim the existing grid rather than
			// blank it. A source change is handled on the return instead,
			// where clearing happens a render earlier.
			if ( ! isNextPage && ! isRefresh ) {
				pagesRef.current = [];
				setMediaList( [] );
			}
			const fetchPage = async ( pageToFetch: number ) =>
				normalizeFetchResult(
					await category.fetch?.(
						// Omit the default first page so sources that forward
						// the query to a strict external API don't receive an
						// unexpected `page` arg. Sources treat a missing query
						// arg as unset.
						( pageToFetch > 1
							? { ...queryWithoutPage, page: pageToFetch }
							: queryWithoutPage ) as InserterMediaRequest
					)
				);
			let pages: InserterMediaItem[][];
			let nextTotals: Pick<
				NormalizedFetchResult,
				'totalItems' | 'totalPages'
			>;
			if ( isNextPage ) {
				// The list goes on with whatever its next page brings. Where
				// the source fails to serve it (an external service that
				// times out, say), the list ends with the pages it has: the
				// totals say so, and the items stay.
				try {
					const result = await fetchPage( page );
					pages = [ ...pagesRef.current, result.mediaItems ];
					nextTotals = result;
				} catch {
					pages = pagesRef.current;
					nextTotals = {
						totalItems: mergePages( pages ).length,
						totalPages: pages.length,
					};
				}
			} else if ( isRefresh && page > 1 ) {
				// Every page listed is fetched again, so the list is replaced
				// where it is. A page that is past the end of the list by now
				// is refused by some sources, and leaves no items.
				const [ firstResult, ...otherResults ] = await Promise.all( [
					fetchPage( 1 ),
					...Array.from( { length: page - 1 }, ( _, index ) =>
						fetchPage( index + 2 ).catch( () =>
							normalizeFetchResult( [] )
						)
					),
				] );
				pages = [ firstResult, ...otherResults ].map(
					( result ) => result.mediaItems
				);
				nextTotals = firstResult;
			} else {
				const result = await fetchPage( page );
				pages = [ result.mediaItems ];
				nextTotals = result;
			}
			if ( request === lastRequestRef.current ) {
				pagesRef.current = pages;
				// Set together so the grid and the totals never disagree.
				setMediaList( mergePages( pages ) );
				setResolvedSource( category.name );
				setTotals( {
					totalItems: nextTotals.totalItems,
					totalPages: nextTotals.totalPages,
				} );
				setIsLoading( false );
				setIsLoadingMore( false );
			}
		} )();
	}, [
		category.name,
		category.fetch,
		...Object.values( query ),
		refreshKey,
	] );
	// `DataViews` holds on to the last non-empty list it was given while a
	// fetch is in flight, which is what keeps the list visible while it is
	// refreshed. A source change isn't a refresh though, so the list has to
	// be empty before the fetch starts: clearing it in the effect above would
	// be one render too late, by which point `DataViews` has already taken a
	// copy. Report empty until the requested source resolves.
	const isSwitchingSource = resolvedSource !== category.name;
	return {
		// The list is set with the resolved source.
		mediaList: isSwitchingSource ? EMPTY_MEDIA_LIST : mediaList!,
		isLoading,
		isLoadingMore,
		isSwitchingSource,
		// Held back too, so the list can't go on by the previous source's
		// totals.
		totalItems: isSwitchingSource ? undefined : totals.totalItems,
		totalPages: isSwitchingSource ? undefined : totals.totalPages,
	};
}

/**
 * The media categories available, and whether or not the list has been resolved.
 * `hasResolved` allows a consumer to distinguish between "no categories available"
 * and "still determining available categories." (i.e. categories are loading)
 *
 * @param rootClientId The client id of the insertion point.
 * @return The categories, and whether they have been worked out yet.
 */
export function useMediaCategories( rootClientId?: string | null ): {
	categories: InserterMediaCategory[];
	hasResolved: boolean;
} {
	const [ categories, setCategories ] = useState< InserterMediaCategory[] >(
		[]
	);
	// Stays true once set: a later run (the insertion point moved, say)
	// refreshes the list in place rather than emptying the tab again.
	const [ hasResolved, setHasResolved ] = useState( false );

	const inserterMediaCategories = useSelect(
		( select ) =>
			unlock( select( blockEditorStore ) ).getInserterMediaCategories(),
		[]
	);
	const { canInsertImage, canInsertVideo, canInsertAudio, canInsertFile } =
		useSelect(
			( select ) => {
				const { canInsertBlockType } = select( blockEditorStore );
				return {
					canInsertImage: canInsertBlockType(
						'core/image',
						rootClientId
					),
					canInsertVideo: canInsertBlockType(
						'core/video',
						rootClientId
					),
					canInsertAudio: canInsertBlockType(
						'core/audio',
						rootClientId
					),
					canInsertFile: canInsertBlockType(
						'core/file',
						rootClientId
					),
				};
			},
			[ rootClientId ]
		);
	useEffect( () => {
		( async () => {
			const _categories: InserterMediaCategory[] = [];
			// If `inserterMediaCategories` is not defined in
			// block editor settings, do not show any media categories.
			if ( ! inserterMediaCategories ) {
				setHasResolved( true );
				return;
			}
			// Loop through categories to check if they have at least one media item.
			const categoriesHaveMedia = new Map(
				await Promise.all(
					inserterMediaCategories.map(
						async (
							category: InserterMediaCategory
						): Promise< [ string, boolean ] > => {
							// Some sources are external and we don't need to make a request.
							if ( category.isExternalResource ) {
								return [ category.name, true ];
							}
							let results: InserterMediaItem[] = [];
							try {
								const { mediaItems } = normalizeFetchResult(
									// Sources treat a missing search as none.
									await category.fetch( {
										per_page: 1,
									} as InserterMediaRequest )
								);
								results = mediaItems;
							} catch {
								// If the request fails, we shallow the error and just don't show
								// the category, in order to not break the media tab.
							}
							return [ category.name, !! results.length ];
						}
					)
				)
			);
			// We need to filter out categories that don't have any media items or
			// whose corresponding block type is not allowed to be inserted, based
			// on the category's `mediaType`. A category that provides an
			// `emptyMessage` stays in the list even when empty, so it can show
			// that message (e.g. Attachments, to expose its "Attach" action).
			const canInsertMediaType = {
				image: canInsertImage,
				video: canInsertVideo,
				audio: canInsertAudio,
				file: canInsertFile,
			};
			inserterMediaCategories.forEach(
				( category: InserterMediaCategory ) => {
					if (
						canInsertMediaType[ category.mediaType ] &&
						( categoriesHaveMedia.get( category.name ) ||
							category.emptyMessage )
					) {
						_categories.push( category );
					}
				}
			);
			if ( !! _categories.length ) {
				setCategories( _categories );
			}
			setHasResolved( true );
		} )();
	}, [
		canInsertImage,
		canInsertVideo,
		canInsertAudio,
		canInsertFile,
		inserterMediaCategories,
	] );
	return { categories, hasResolved };
}
