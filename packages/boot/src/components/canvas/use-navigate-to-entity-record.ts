import { useCallback, useMemo } from '@wordpress/element';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as noticesStore } from '@wordpress/notices';
import { decodeEntities } from '@wordpress/html-entities';
import { __, sprintf } from '@wordpress/i18n';
import {
	useNavigate,
	useSearch,
	privateApis as routePrivateApis,
} from '@wordpress/route';
import { store as bootStore } from '../../store';
import { isValidViewport } from './viewport';
import { unlock } from '../../lock-unlock';

const { useCanGoBack, useRouter } = unlock( routePrivateApis );

/*
 * The route tree is assembled from routes registered at runtime, so TanStack has
 * no search schema to infer and types `search` against a placeholder. Describe
 * the two calls this module makes instead.
 */
type Navigate = ( options: {
	to?: string;
	replace?: boolean;
	search?: (
		previous: Record< string, unknown >
	) => Record< string, unknown >;
} ) => void;

export interface TrailItem {
	postType: string;
	postId: string;
}

/**
 * Reads the trail of entities navigated through from the URL, keeping only
 * well-formed items: the search string is the user's to edit.
 *
 * @param value The `trail` search value.
 * @return The trail, outermost entity first.
 */
function parseTrail( value: unknown ): TrailItem[] {
	if ( ! Array.isArray( value ) ) {
		return [];
	}
	return value.flatMap( ( item ) => {
		const { postType, postId } = ( item ?? {} ) as Record<
			string,
			unknown
		>;
		if (
			typeof postType !== 'string' ||
			! postType ||
			( typeof postId !== 'string' && typeof postId !== 'number' ) ||
			postId === ''
		) {
			return [];
		}
		return [ { postType, postId: String( postId ) } ];
	} );
}

interface NavigateParams {
	postType: string;
	postId: string;
	viewport?: string;
}

/**
 * Builds the editor's entity navigation callbacks.
 *
 * The editor uses these to move between an entity and one nested inside it —
 * a template part or a synced pattern reached from the block inspector. They
 * are passed through the editor settings, where `onNavigateToEntityRecord`
 * gates the inspector's edit affordance and `onNavigateToPreviousEntityRecord`
 * gates the document bar's back button.
 *
 * @param postType Post type rendered in the canvas, if the route names one.
 * @param postId   Post ID rendered in the canvas, if the route names one.
 *                 Each entity navigated into adds the one being left to a trail kept in the
 *                 URL, so reloading or sharing the link keeps the way back, however deep.
 *                 The editor reads it as `entityTrail` and jumps along it with
 *                 `onNavigateToEntityTrail`.
 *
 * @return The callbacks and trail, for spreading into the editor settings.
 */
export default function useNavigateToEntityRecord(
	postType?: string,
	postId?: string
) {
	const navigate = useNavigate() as Navigate;
	const search = useSearch( { strict: false } ) as {
		focusMode?: unknown;
		trail?: unknown;
	};
	const trail = useMemo( () => parseTrail( search.trail ), [ search.trail ] );
	const registry = useRegistry();
	const getEntityLink = useSelect(
		( select ) => select( bootStore ).getEntityLink,
		[]
	);
	const router = useRouter();
	const canGoBack = useCanGoBack();

	const onNavigateToEntityRecord = useCallback(
		( params: NavigateParams ) => {
			/*
			 * Stash the block selected in the entity being left, so returning to
			 * it can restore the user's place. The edits hold the external
			 * client ID, which `onChangeSelection` has already resolved.
			 *
			 * The entity being left is the one the canvas shows. A route that
			 * names none shows the homepage, which the editor resolves the same
			 * way.
			 */
			const homePage =
				postType || postId
					? null
					: ( unlock(
							registry.select( coreStore )
						).getHomePage() as {
							postType?: string;
							postId?: string;
						} | null );
			const currentPostType = postType || homePage?.postType;
			const currentPostId = postId || homePage?.postId;
			const edits = (
				currentPostType && currentPostId
					? registry
							.select( coreStore )
							.getEntityRecordEdits(
								'postType',
								currentPostType,
								currentPostId
							)
					: undefined
			) as { selection?: { selectionStart?: { clientId?: string } } };
			const selectedBlock = edits?.selection?.selectionStart?.clientId;

			if ( selectedBlock ) {
				navigate( {
					search: ( previous: Record< string, unknown > ) => ( {
						...previous,
						selectedBlock,
					} ),
					replace: true,
				} );
			}

			/*
			 * An entity can ask to be edited at a particular width — a
			 * navigation overlay meant for mobile. The width is where the entity
			 * opens, not something the entity being left carries away: a width
			 * set from the device preview is view state, and an entity that asks
			 * for none opens at the default.
			 */
			const requestedViewport = params.viewport?.toLowerCase();
			const hasRequestedViewport = isValidViewport( requestedViewport );

			/*
			 * `focusMode` marks the entity as one navigated into rather than
			 * opened directly, which is what offers the way back out. The search
			 * is replaced rather than extended so the block stashed above stays
			 * with the entity it belongs to.
			 */
			const to = getEntityLink( params.postType, params.postId );
			const nextTrail =
				currentPostType && currentPostId
					? [
							...trail,
							{
								postType: currentPostType,
								postId: String( currentPostId ),
							},
						]
					: trail;

			if ( to ) {
				navigate( {
					to,
					search: () => ( {
						focusMode: true,
						trail: nextTrail,
						...( hasRequestedViewport
							? { viewport: requestedViewport }
							: {} ),
					} ),
				} );
			}
		},
		[ navigate, registry, getEntityLink, postType, postId, trail ]
	);

	/*
	 * Opens the entity at a point in the trail, keeping the trail that led to
	 * it. The first is the entity the trail started from, opened as it would
	 * be directly.
	 */
	const onNavigateToEntityTrail = useCallback(
		( index: number ) => {
			const item = trail[ index ];
			const to = item && getEntityLink( item.postType, item.postId );
			if ( ! to ) {
				return;
			}
			navigate( {
				to,
				search: () =>
					index > 0
						? { focusMode: true, trail: trail.slice( 0, index ) }
						: {},
			} );
		},
		[ trail, getEntityLink, navigate ]
	);

	/*
	 * Only entities navigated into offer a way back out. The editor reads this
	 * as the entity being a focused one, giving it the document bar's back
	 * button and the surrounding padding, so an entity opened directly — from a
	 * list, say — must not have it. `canGoBack` covers reloading such a URL,
	 * where the marker survives but the history to return to does not.
	 */
	const isFocusMode = !! search.focusMode;
	const onNavigateToPreviousEntityRecord = useMemo( () => {
		/*
		 * With a trail the way back is known even without history, as after a
		 * reload. History is still preferred when there is some, since it
		 * restores the block that was selected there.
		 */
		if ( trail.length ) {
			return canGoBack
				? () => router.history.back()
				: () => onNavigateToEntityTrail( trail.length - 1 );
		}
		return isFocusMode && canGoBack
			? () => router.history.back()
			: undefined;
	}, [ trail, isFocusMode, canGoBack, router, onNavigateToEntityTrail ] );

	return {
		onNavigateToEntityRecord,
		onNavigateToPreviousEntityRecord,
		onNavigateToEntityTrail: trail.length
			? onNavigateToEntityTrail
			: undefined,
		entityTrail: trail,
	};
}

interface ActionItem {
	id: string | number;
	type: string;
	title?: string | { rendered?: string };
	status?: string;
}

// Statuses a post can be put back to by undoing its move to the trash.
const RESTORABLE_STATUSES = [
	'publish',
	'future',
	'draft',
	'pending',
	'private',
];

/**
 * Builds the callback the editor runs after a post action.
 *
 * Actions taken from inside the editor act on the entity being edited, so
 * trashing or deleting one leaves the canvas showing something that is no
 * longer there, and duplicating one gives no way to reach the copy.
 *
 * On a page with a rail, the editor stays on screen: trashing or deleting
 * opens the homepage rather than a list, and a move to the trash can be
 * undone from its notice, which restores the item and reopens it.
 *
 * @param postType Post type rendered in the canvas.
 * @return The callback, for passing to the editor.
 */
export function useActionPerformed( postType?: string ) {
	const navigate = useNavigate() as Navigate;
	const registry = useRegistry();
	const { createSuccessNotice, createErrorNotice } =
		useDispatch( noticesStore );
	const getEntityLink = useSelect(
		( select ) => select( bootStore ).getEntityLink,
		[]
	);
	const hasRail = useSelect(
		( select ) => select( bootStore ).getViews().length > 0,
		[]
	);

	return useCallback(
		( actionId: string, items: ActionItem[] ) => {
			switch ( actionId ) {
				case 'move-to-trash':
				case 'permanently-delete':
				case 'delete-post': {
					if ( ! hasRail ) {
						const to = postType && getEntityLink( postType );
						if ( to ) {
							navigate( { to, search: () => ( {} ) } );
						}
						break;
					}

					// The rail's views reach everything else from the editor,
					// so it stays: the homepage is always there to show.
					navigate( { to: '/', search: () => ( {} ) } );

					const item = items[ 0 ];
					if ( actionId !== 'move-to-trash' || items.length !== 1 ) {
						break;
					}
					const status =
						item.status &&
						RESTORABLE_STATUSES.includes( item.status )
							? item.status
							: 'draft';
					const undo = async () => {
						const { editEntityRecord, saveEditedEntityRecord } =
							registry.dispatch( coreStore );
						try {
							editEntityRecord( 'postType', item.type, item.id, {
								status,
							} );
							await saveEditedEntityRecord(
								'postType',
								item.type,
								item.id,
								{ throwOnError: true }
							);
						} catch {
							createErrorNotice(
								__( 'The item couldn’t be restored.' ),
								{ type: 'snackbar' }
							);
							return;
						}
						const to = getEntityLink( item.type, item.id );
						if ( to ) {
							navigate( { to } );
						}
					};

					/*
					 * The action has already announced the move under this id.
					 * Reissuing it under the same id replaces that notice rather
					 * than stacking a second one, and adds the way back.
					 */
					const title =
						typeof item.title === 'string'
							? item.title
							: item.title?.rendered;
					createSuccessNotice(
						sprintf(
							/* translators: %s: The item's title. */
							__( '"%s" moved to the trash.' ),
							decodeEntities( title ?? '' ) || __( '(no title)' )
						),
						{
							type: 'snackbar',
							id: 'move-to-trash-action',
							actions: [ { label: __( 'Undo' ), onClick: undo } ],
						}
					);
					break;
				}

				case 'duplicate-post': {
					const newItem = items[ 0 ];
					const to = getEntityLink( newItem.type, newItem.id );

					if ( ! to ) {
						break;
					}

					const title =
						typeof newItem.title === 'string'
							? newItem.title
							: newItem.title?.rendered;

					/*
					 * The action has already announced the copy under this id.
					 * Reissuing it under the same id replaces that notice rather
					 * than stacking a second one, and adds the way to reach it.
					 */
					createSuccessNotice(
						sprintf(
							// translators: %s: Title of the created post or template, e.g: "Hello world".
							__( '"%s" successfully created.' ),
							decodeEntities( title ?? '' ) || __( '(no title)' )
						),
						{
							type: 'snackbar',
							id: 'duplicate-post-action',
							actions: [
								{
									label: __( 'Edit' ),
									onClick: () => navigate( { to } ),
								},
							],
						}
					);
					break;
				}
			}
		},
		[
			navigate,
			registry,
			createSuccessNotice,
			createErrorNotice,
			getEntityLink,
			hasRail,
			postType,
		]
	);
}
