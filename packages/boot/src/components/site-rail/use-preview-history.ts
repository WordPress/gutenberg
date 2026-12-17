import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import {
	createContext,
	useCallback,
	useEffect,
	useMemo,
	useState,
} from '@wordpress/element';
import { privateApis as routePrivateApis } from '@wordpress/route';
import { store as bootStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { dropEntriesFrom, findPreview, recordEntry } from './preview-history';
import type { HistoryEntries } from './preview-history';

const { useLocation, useRouter } = unlock( routePrivateApis );

// Where the router keeps an entry's place in the browser's history.
const INDEX_KEY = '__TSR_index';

interface Location {
	pathname: string;
	state: { [ INDEX_KEY ]?: number };
}

/**
 * Goes back and ahead between the documents that were previewed, as a
 * browser does between pages. Each is missing when there is nowhere to go.
 */
export interface PreviewHistory {
	onPrevious?: () => void;
	onNext?: () => void;
}

/**
 * The history of previewed documents, for the editor's header.
 */
export const PreviewHistoryContext = createContext< PreviewHistory >( {} );

// A template's id is written in a path with its slashes encoded, once or
// twice depending on who wrote it.
function decodePath( path: string ) {
	try {
		return decodeURIComponent( decodeURIComponent( path ) );
	} catch {
		return path;
	}
}

/**
 * Keeps the history of the documents that were previewed on this visit.
 *
 * It moves through the browser's own history, so the two always agree, and
 * skips the places where a document was only edited.
 *
 * @param isPreviewing Whether the open document is being previewed.
 * @return What goes to the previous document and to the next one.
 */
export function usePreviewHistory( isPreviewing: boolean ): PreviewHistory {
	const { history } = useRouter();
	const { pathname, state } = useLocation() as Location;
	const index = state[ INDEX_KEY ] ?? 0;
	const [ entries, setEntries ] = useState< HistoryEntries >( {} );

	useEffect(
		() =>
			history.subscribe(
				( {
					location,
					action,
				}: {
					location: Location;
					action: { type: string };
				} ) => {
					if ( action.type === 'PUSH' ) {
						setEntries( ( current ) =>
							dropEntriesFrom(
								current,
								location.state[ INDEX_KEY ] ?? 0
							)
						);
					}
				}
			),
		[ history ]
	);

	useEffect( () => {
		setEntries( ( current ) =>
			recordEntry( current, index, pathname, isPreviewing )
		);
	}, [ index, pathname, isPreviewing ] );

	// The homepage can also be open as the page or the template it shows.
	const homePath = useSelect( ( select ) => {
		const homePage = unlock( select( coreStore ) ).getHomePage() as {
			postType?: string;
			postId?: string;
		} | null;
		return homePage?.postType && homePage.postId
			? select( bootStore ).getEntityLink(
					homePage.postType,
					homePage.postId
				)
			: undefined;
	}, [] );
	const getKey = useCallback(
		( path: string ) =>
			decodePath( path === '/' ? ( homePath ?? path ) : path ),
		[ homePath ]
	);

	return useMemo( () => {
		const goTo = ( offset?: number ) =>
			offset ? () => history.go( offset ) : undefined;
		return {
			onPrevious: goTo( findPreview( entries, index, -1, getKey ) ),
			onNext: goTo( findPreview( entries, index, 1, getKey ) ),
		};
	}, [ entries, index, getKey, history ] );
}
