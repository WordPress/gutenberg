import { dispatch } from '@wordpress/data';
import { CRDT_RECORD_MAP_KEY, Y } from '@wordpress/sync';
import { subscribeToSelectionChanges, type LocalSelection } from './provider';
import { BaseAwarenessState, baseEqualityFieldChecks } from './base-awareness';
import { isCollaboratorInfo } from './utils';
import {
	getBlockPathInYdoc,
	getContainingBlockYMap,
	resolveBlockClientIdByPath,
} from './block-lookup';
import {
	AWARENESS_CURSOR_UPDATE_THROTTLE_IN_MS,
	LOCAL_CURSOR_UPDATE_DEBOUNCE_IN_MS,
} from './config';
import { STORE_NAME as coreStore } from '../name';
import {
	asHtmlStringIndex,
	htmlIndexToRichTextOffset,
} from '../utils/crdt-utils';
import {
	areSelectionsStatesEqual,
	getSelectionState,
	SelectionType,
	SelectionDirection,
} from '../utils/crdt-user-selections';
import type { ResolvedSelection, WPBlockSelection } from '../types';
import type { EntityAwareness, EntitySelection } from '../entity-sync';
import type { YBlocks } from '../utils/crdt-blocks';
import type { EditorStoreBlock } from './block-lookup';
import type {
	DebugCollaboratorData,
	EditorState,
	PostEditorState,
	PostSaveEvent,
	SerializableYItem,
	YDocDebugData,
} from './types';

// Remote positions arrive as plain JSON, so instanceof cannot identify them.
function isRelativePosition( value: unknown ): value is Y.RelativePosition {
	return (
		typeof value === 'object' &&
		value !== null &&
		'item' in value &&
		'type' in value &&
		'tname' in value &&
		'assoc' in value
	);
}

export class PostEditorAwareness
	extends BaseAwarenessState< PostEditorState >
	implements EntityAwareness
{
	protected equalityFieldChecks = {
		...baseEqualityFieldChecks,
		editorState: this.areEditorStatesEqual,
	};

	public constructor(
		doc: Y.Doc,
		private kind: string,
		private name: string,
		private postId: number
	) {
		super( doc );
	}

	protected onSetUp(): void {
		super.onSetUp();

		this.subscribeToCollaboratorSelectionChanges();
	}

	/**
	 * Subscribe to collaborator selection changes and update the selection state.
	 */
	private subscribeToCollaboratorSelectionChanges(): void {
		let localCursorTimeout: NodeJS.Timeout | null = null;
		let selectionBeforeDebounce: LocalSelection | undefined;

		const unsubscribe = subscribeToSelectionChanges(
			( selection, previous ) => {
				// Compare against the first selection in the debounce window so
				// intermediate changes do not reverse the selection direction.
				selectionBeforeDebounce ??= previous;
				void this.updateSelectionInEntityRecord( selection );

				// A click can report the block before it reports the text offset.
				if ( localCursorTimeout ) {
					clearTimeout( localCursorTimeout );
				}

				localCursorTimeout = setTimeout( () => {
					const { selectionStart, selectionEnd } = selection;
					const selectionDirection =
						selectionBeforeDebounce &&
						detectSelectionDirection(
							selectionBeforeDebounce,
							selection
						);
					selectionBeforeDebounce = undefined;

					const selectionState = getSelectionState(
						selectionStart,
						selectionEnd,
						this.doc,
						{ selectionDirection }
					);

					this.setThrottledLocalStateField(
						'editorState',
						{ selection: selectionState },
						AWARENESS_CURSOR_UPDATE_THROTTLE_IN_MS
					);
				}, LOCAL_CURSOR_UPDATE_DEBOUNCE_IN_MS );
			}
		);

		this.once( 'destroy', () => {
			unsubscribe();
			if ( localCursorTimeout ) {
				clearTimeout( localCursorTimeout );
			}
		} );
	}

	/**
	 * Report new saves from the shared document. Ignore historical saves
	 * received during initial sync or reconnection.
	 *
	 * @param listener Receives the save timestamp, client ID and post status.
	 * @return A function that stops observing saves.
	 */
	public onPostSave(
		listener: ( event: PostSaveEvent ) => void
	): () => void {
		const stateMap = this.doc.getMap( 'state' );
		const recordMap = this.doc.getMap( CRDT_RECORD_MAP_KEY );
		const setupTime = Date.now();

		const observer = ( event: Y.YMapEvent< unknown > ) => {
			if ( ! event.keysChanged.has( 'savedAt' ) ) {
				return;
			}

			const savedAt = stateMap.get( 'savedAt' );
			const savedByClientId = stateMap.get( 'savedBy' );
			if (
				typeof savedAt === 'number' &&
				typeof savedByClientId === 'number' &&
				savedAt > setupTime
			) {
				const status = recordMap.get( 'status' );
				listener( {
					savedAt,
					savedByClientId,
					postStatus: typeof status === 'string' ? status : undefined,
				} );
			}
		};

		stateMap.observe( observer );
		return () => stateMap.unobserve( observer );
	}

	/**
	 * Update the entity record with the current collaborator's selection.
	 *
	 * @param selection The local editor selection.
	 */
	private async updateSelectionInEntityRecord(
		selection: LocalSelection
	): Promise< void > {
		// Send an entityRecord `selection` update if we have a selection.
		//
		// Normally WordPress updates the `selection` property of the post when changes are made to blocks.
		// In a multi-user setup, block changes can occur from other users. When an entity is updated from another
		// user's changes, useBlockSync() in Gutenberg will reset the user's selection to the last saved selection.
		//
		// Manually adding an edit for each movement ensures that other user's changes to the document will
		// not cause the local user's selection to reset to the last local change location.
		const edits = {
			selection,
		};

		const options = {
			undoIgnore: true,
		};

		// @ts-expect-error Types are not provided when using the store name instead of the store instance.
		dispatch( coreStore ).editEntityRecord(
			this.kind,
			this.name,
			this.postId,
			edits,
			options
		);
	}

	/**
	 * Check if two editor states are equal.
	 *
	 * @param state1 - The first editor state.
	 * @param state2 - The second editor state.
	 * @return True if the editor states are equal, false otherwise.
	 */
	private areEditorStatesEqual(
		state1?: EditorState,
		state2?: EditorState
	): boolean {
		if ( ! state1 || ! state2 ) {
			return state1 === state2;
		}

		if ( ! state1.selection || ! state2.selection ) {
			return state1.selection === state2.selection;
		}

		return areSelectionsStatesEqual( state1.selection, state2.selection );
	}

	/**
	 * Resolve a selection state to a text index and block client ID.
	 *
	 * For text-based selections, navigates up from the resolved Y.Text via
	 * AbstractType.parent to find the containing block, then resolves the
	 * local clientId via the block's tree path.
	 * For WholeBlock selections, resolves the block's relative position and
	 * then finds the local clientId via tree path.
	 *
	 * Tree-path resolution is used instead of reading the clientId directly
	 * from the Yjs block because the local block-editor store may use different
	 * clientIds (e.g. in "Show Template" mode where blocks are cloned).
	 *
	 * @param selection - The selection state.
	 * @param blocks    - The tree of block-editor store post content blocks.
	 * @return The rich-text offset and block client ID, or nulls if not resolvable.
	 */
	public resolveSelection(
		selection: EntitySelection,
		blocks: EditorStoreBlock[]
	): ResolvedSelection {
		const unresolved = {
			richTextOffset: null,
			localClientId: null,
			attributeKey: null,
		};

		// The overlay resolves each endpoint of a multi-block selection separately.
		if (
			selection.type === SelectionType.None ||
			selection.type === SelectionType.SelectionInMultipleBlocks
		) {
			return unresolved;
		}

		if ( selection.type === SelectionType.WholeBlock ) {
			if ( ! isRelativePosition( selection.blockPosition ) ) {
				return unresolved;
			}
			const absolutePos = Y.createAbsolutePositionFromRelativePosition(
				selection.blockPosition,
				this.doc
			);

			let localClientId: string | null = null;

			if ( absolutePos && absolutePos.type instanceof Y.Array ) {
				const parentArray = absolutePos.type as YBlocks;
				const block = parentArray.get( absolutePos.index );

				if ( block instanceof Y.Map ) {
					const path = getBlockPathInYdoc( block );
					localClientId = path
						? resolveBlockClientIdByPath( path, blocks )
						: null;
				}
			}

			return {
				richTextOffset: null,
				localClientId,
				attributeKey: null,
			};
		}

		// Text-based selections: resolve cursor position and navigate up.
		// SelectionCursor → cursorPosition; SelectionInOneBlock → cursorStartPosition.
		const cursorPos =
			'cursorPosition' in selection
				? selection.cursorPosition
				: selection.cursorStartPosition;

		if (
			typeof cursorPos !== 'object' ||
			cursorPos === null ||
			! ( 'relativePosition' in cursorPos ) ||
			! isRelativePosition( cursorPos.relativePosition )
		) {
			return unresolved;
		}

		const absolutePosition = Y.createAbsolutePositionFromRelativePosition(
			cursorPos.relativePosition,
			this.doc
		);

		if ( ! absolutePosition ) {
			return unresolved;
		}

		const yType = getContainingBlockYMap( absolutePosition.type );
		const path = yType ? getBlockPathInYdoc( yType ) : null;
		const localClientId = path
			? resolveBlockClientIdByPath( path, blocks )
			: null;

		return {
			richTextOffset: htmlIndexToRichTextOffset(
				absolutePosition.type.toString(),
				asHtmlStringIndex( absolutePosition.index )
			),
			localClientId,
			attributeKey:
				'attributeKey' in cursorPos &&
				typeof cursorPos.attributeKey === 'string'
					? cursorPos.attributeKey
					: null,
		};
	}

	/**
	 * Type guard to check if a struct is a Y.Item (not Y.GC)
	 * @param struct - The struct to check.
	 * @return True if the struct is a Y.Item, false otherwise.
	 */
	private isYItem( struct: Y.Item | Y.GC ): struct is Y.Item {
		return 'content' in struct;
	}

	/**
	 * Get data for debugging, using the awareness state.
	 *
	 * @return {YDocDebugData} The debug data.
	 */
	public getDebugData(): YDocDebugData {
		const ydoc = this.doc;

		// Manually extract doc data to avoid deprecated toJSON method
		const docData: Record< string, unknown > = Object.fromEntries(
			Array.from( ydoc.share, ( [ key, value ] ) => [
				key,
				value.toJSON(),
			] )
		);

		// Build collaboratorMap from awareness store (all collaborators seen this session)
		const collaboratorMapData = new Map< string, DebugCollaboratorData >(
			Array.from( this.getSeenStates().entries() )
				.filter( ( [ , collaboratorState ] ) =>
					isCollaboratorInfo( collaboratorState.collaboratorInfo )
				)
				.map( ( [ clientId, collaboratorState ] ) => [
					String( clientId ),
					{
						name: collaboratorState.collaboratorInfo.name,
						wpUserId: collaboratorState.collaboratorInfo.id,
					},
				] )
		);

		// Serialize Yjs client items to avoid deep nesting
		const serializableClientItems: Record<
			number,
			Array< SerializableYItem >
		> = {};

		ydoc.store.clients.forEach( ( structs, clientId ) => {
			// Filter for Y.Item only (skip Y.GC garbage collection structs)
			const items = structs.filter( this.isYItem );

			serializableClientItems[ clientId ] = items.map( ( item ) => {
				const { left, right, ...rest } = item;

				return {
					...rest,
					left: left
						? {
								id: left.id,
								length: left.length,
								origin: left.origin,
								content: left.content,
							}
						: null,
					right: right
						? {
								id: right.id,
								length: right.length,
								origin: right.origin,
								content: right.content,
							}
						: null,
				};
			} );
		} );

		return {
			doc: docData,
			clients: serializableClientItems,
			collaboratorMap: Object.fromEntries( collaboratorMapData ),
		};
	}
}

/**
 * Detect the direction of a selection change by comparing old and new edges.
 *
 * When the user extends a selection backward (e.g. Shift+Left), the
 * selectionStart edge moves while selectionEnd stays fixed, so the caret
 * is at the start.  The reverse is true for forward extension.
 *
 * @param previous The selection before the first change.
 * @param current  The latest selection.
 * @return The detected direction, defaulting to Forward when indeterminate.
 */
function detectSelectionDirection(
	previous: LocalSelection,
	current: LocalSelection
): SelectionDirection {
	const startMoved = ! areBlockSelectionsEqual(
		previous.selectionStart,
		current.selectionStart
	);
	const endMoved = ! areBlockSelectionsEqual(
		previous.selectionEnd,
		current.selectionEnd
	);

	if ( startMoved && ! endMoved ) {
		return SelectionDirection.Backward;
	}

	return SelectionDirection.Forward;
}

/**
 * Compare two WPBlockSelection objects by value.
 *
 * @param a - First selection.
 * @param b - Second selection.
 * @return True if all fields are equal.
 */
function areBlockSelectionsEqual(
	a: Partial< WPBlockSelection >,
	b: Partial< WPBlockSelection >
): boolean {
	return (
		a.clientId === b.clientId &&
		a.attributeKey === b.attributeKey &&
		a.offset === b.offset
	);
}
