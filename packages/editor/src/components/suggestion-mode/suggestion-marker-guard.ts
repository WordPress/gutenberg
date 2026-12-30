/**
 * Keeps synced content from re-attributing inline suggestion markers.
 *
 * Real-time collaboration merges rich text as HTML strings, so two peers
 * marking overlapping text come out of the merge as stacked markers in
 * whatever order the merge produced, possibly with one marker repeated, and a
 * last-writer-wins attribute merge can swap a marker's id.
 *
 * The local writers always leave stacks in canonical order. So the guard can
 * run on every content change, whatever its origin, and only ever acts on
 * merged content. It resolves it with `guardSyncedValue`: canonical order,
 * swapped ids restored, and markers dropped when they are empty or their id
 * is not a suggestion on this post. One peer writes each correction (see
 * `guardSyncedValue`), so the corrective writes converge. The correction is
 * not an edit: it bypasses Suggestion mode's interceptor and stays off the
 * undo stack.
 */
import { useEffect, useRef, useState } from '@wordpress/element';
import { useRegistry, useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import {
	privateApis as coreDataPrivateApis,
	store as coreStore,
} from '@wordpress/core-data';
import { RichTextData } from '@wordpress/rich-text';
import { guardSyncedValue } from '../inline-suggestions';
import { toRichTextRecord } from '../inline-suggestions/rich-text-record';
import { unlock } from '../../lock-unlock';
import { store as editorStore } from '../../store';
import { getBlockTreeVersion } from './block-tree-version';
import { isOldestOwnSession } from './is-oldest-own-session';
import { useSuggestionSession } from './suggestion-session';
import { useSuggestionStore } from './suggestion-store';

const { useActiveCollaborators } = unlock( coreDataPrivateApis );

/**
 * Invisible component that guards every rich-text attribute in the editor.
 * Mounted for every intent: synced content arrives whatever the local user
 * is doing.
 *
 * @return {null} Renders nothing.
 */
export default function SuggestionMarkerGuard() {
	const registry = useRegistry();
	const store = useSuggestionStore();
	const { requestInterceptorBypass } = useSuggestionSession();
	const { postId, postType } = useSelect( ( select ) => {
		const editor = select( editorStore );
		return {
			postId: ( editor?.getCurrentPostId() ?? null ) as number | null,
			postType: editor?.getCurrentPostType() ?? null,
		};
	}, [] );
	const collaborators = useActiveCollaborators( postId, postType );
	// Read from the store subscription, which outlives a render.
	const collaboratorsRef = useRef( collaborators );
	useEffect( () => {
		collaboratorsRef.current = collaborators;
	}, [ collaborators ] );

	/*
	 * The hook above reads who else is here in an effect, so its first answer
	 * is empty either way. Wait for the render after it: electing a writer
	 * from that answer makes every tab the only one.
	 */
	const [ readyPostId, setReadyPostId ] = useState< number | null >();
	useEffect( () => {
		setReadyPostId( postId );
	}, [ postId ] );
	const isReady = readyPostId === postId;

	useEffect( () => {
		if ( ! isReady ) {
			return;
		}
		const blockEditor = registry.select( blockEditorStore );
		let lastVersion: object | null = null;
		// The last value seen per block attribute, for the id comparison.
		const previous = new Map< string, RichTextData >();
		// The blocks of the last check.
		let lastClientIds: string[] = [];
		// Values already checked, including the guard's own corrections.
		const checked = new WeakSet< RichTextData >();

		// Slots whose check had to ask about a note still being looked up, with
		// the value they held before the change, to check again once it is.
		const awaiting = new Map< string, RichTextData | undefined >();
		const rechecking = new Map< string, RichTextData | undefined >();
		let lookingUp = false;

		/*
		 * Only a lookup that answered settles it: the note exists on another
		 * post, or the server has no such comment. A failed request or a
		 * note not loaded yet is not proof, since a peer's marker can arrive
		 * before its note.
		 */
		const isForeign = ( id: string ) => {
			const foreign = store.isForeignNote(
				id,
				registry.select( editorStore )?.getCurrentPostId()
			);
			if ( foreign === undefined ) {
				lookingUp = true;
				return false;
			}
			return foreign;
		};

		const isPending = ( id: string ) => {
			const note = store.getSuggestion( Number( id ) );
			// Not loaded yet, which is not the same as not pending.
			if ( ! note ) {
				isForeign( id );
			}
			return !! note?.awaitingDecision;
		};

		/*
		 * The election picks a user, who can have the post open in more than
		 * one tab. Only one of those tabs stands for them: an empty id is
		 * never elected.
		 */
		const userId = () => {
			if ( ! isOldestOwnSession( collaboratorsRef.current ) ) {
				return '';
			}
			const id = registry.select( coreStore )?.getCurrentUser?.()?.id;
			return id ? String( id ) : undefined;
		};

		/*
		 * A sync can bring a block back under another client id. The value
		 * seen last is then the one the removed block had: without it, this
		 * peer could elect itself for a correction another peer writes too.
		 */
		const valueBeforeRemount = (
			key: string,
			value: RichTextData,
			removedIds: string[]
		) => {
			const candidates = removedIds
				.map( ( clientId ) => previous.get( `${ clientId }:${ key }` ) )
				.filter( ( candidate ) => candidate?.text === value.text );
			return candidates.length === 1 ? candidates[ 0 ] : undefined;
		};

		const check = () => {
			const version = getBlockTreeVersion( blockEditor );
			if ( ! version || version === lastVersion ) {
				return;
			}
			lastVersion = version;
			const clientIds = blockEditor.getClientIdsWithDescendants();
			const present = new Set( clientIds );
			const removedIds = lastClientIds.filter(
				( clientId ) => ! present.has( clientId )
			);
			lastClientIds = clientIds;
			for ( const clientId of clientIds ) {
				const attributes = blockEditor.getBlockAttributes( clientId );
				for ( const [ key, value ] of Object.entries(
					attributes ?? {}
				) ) {
					if (
						! ( value instanceof RichTextData ) ||
						checked.has( value )
					) {
						continue;
					}
					checked.add( value );
					const slot = `${ clientId }:${ key }`;
					const before = rechecking.has( slot )
						? rechecking.get( slot )
						: ( previous.get( slot ) ??
							valueBeforeRemount( key, value, removedIds ) );
					previous.set( slot, value );
					lookingUp = false;
					const guarded = guardSyncedValue(
						before && toRichTextRecord( before )!,
						toRichTextRecord( value )!,
						{ isPending, isForeign, userId: userId() }
					);
					if ( lookingUp ) {
						/*
						 * A slot already waiting keeps the value from before
						 * its first change, as long as it can still be
						 * compared with.
						 */
						const waiting = awaiting.get( slot );
						awaiting.set(
							slot,
							waiting?.text === value.text ? waiting : before
						);
					}
					if ( ! guarded ) {
						continue;
					}
					const fixed = new RichTextData( guarded as any );
					checked.add( fixed );
					previous.set( slot, fixed );
					const dispatch = registry.dispatch( blockEditorStore );
					requestInterceptorBypass( clientId, { isCapture: false } );
					dispatch.__unstableMarkNextChangeAsNotPersistent?.();
					dispatch.updateBlockAttributes( clientId, {
						[ key ]: fixed,
					} );
				}
			}
		};

		// A lookup that settled can make a marker foreign: check its slot
		// again, against what it held before the marker arrived.
		const recheck = () => {
			if ( ! awaiting.size ) {
				return;
			}
			rechecking.clear();
			for ( const [ pending, before ] of awaiting ) {
				rechecking.set( pending, before );
				const [ clientId, key ] = pending.split( ':' );
				const value =
					blockEditor.getBlockAttributes( clientId )?.[ key ];
				if ( value instanceof RichTextData ) {
					checked.delete( value );
				}
			}
			awaiting.clear();
			lastVersion = null;
			check();
			rechecking.clear();
		};

		check();
		const unsubscribeBlocks = registry.subscribe( check, blockEditorStore );
		const unsubscribeCore = registry.subscribe( recheck, coreStore );
		return () => {
			unsubscribeBlocks();
			unsubscribeCore();
		};
	}, [ registry, store, requestInterceptorBypass, isReady ] );

	return null;
}
