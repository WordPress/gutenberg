import { useCallback, useMemo } from '@wordpress/element';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { parse, __unstableSerializeAndClean } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import fastDeepEqual from 'fast-deep-equal/es6/index.js';
import { store as coreStore } from '../';
import useEntityId from './use-entity-id';
import { updateFootnotesFromMeta } from '../footnotes';
import { getCachedBlocks, setCachedBlocks } from '../parsed-blocks-cache';
import type {
	EntityBlockEditorChangeOptions,
	EntityBlockEditorOptions,
	EntityBlockEditorRecord,
	EntityBlockEditorResult,
} from './types';

const EMPTY_ARRAY: Array< Block > = [];

/**
 * Whether two selections put the caret in the same place, in the same copy.
 * Fields that don't say where the caret is, such as `initialPosition`, are
 * left out: writing a selection that differs only in those would make the
 * next edit's undo level hold a change of the selection alone, which an undo
 * would then spend without changing anything the user can see.
 *
 * @param a A selection.
 * @param b Another selection.
 *
 * @return Whether the caret is in the same place.
 */
function isSameCaret( a: unknown, b: unknown ): boolean {
	const pick = ( selection: unknown ) => {
		const { selectionStart, selectionEnd, controller } = ( selection ??
			{} ) as Record< string, unknown >;
		return { selectionStart, selectionEnd, controller };
	};
	return fastDeepEqual( pick( a ), pick( b ) );
}

/**
 * Hook that returns block content getters and setters for
 * the nearest provided entity of the specified type.
 *
 * The return value has the shape `[ blocks, onInput, onChange ]`.
 * `onInput` is for block changes that don't create undo levels
 * or dirty the post, non-persistent changes, and `onChange` is for
 * persistent changes. They map directly to the props of a
 * `BlockEditorProvider` and are intended to be used with it,
 * or similar components or hooks.
 *
 * @param kind       The entity kind.
 * @param name       The entity name.
 * @param options
 * @param options.id An entity ID to use instead of the context-provided one.
 *
 * @return The block array and setters.
 */
export default function useEntityBlockEditor(
	kind: string,
	name: string,
	{ id: _id }: EntityBlockEditorOptions = {}
): EntityBlockEditorResult {
	const providerId = useEntityId( kind, name );
	const id = _id ?? providerId;
	const { content, editedBlocks, meta } = useSelect(
		( select ) => {
			if ( ! id ) {
				return {};
			}
			const { getEditedEntityRecord } = select( coreStore );
			// A missing record is `false`, whose fields read as `undefined`.
			const editedRecord = getEditedEntityRecord(
				kind,
				name,
				id
			) as EntityBlockEditorRecord;
			return {
				editedBlocks: editedRecord.blocks,
				content: editedRecord.content,
				meta: editedRecord.meta,
			};
		},
		[ kind, name, id ]
	);
	const { __unstableCreateUndoLevel, editEntityRecord } =
		useDispatch( coreStore );
	const registry = useRegistry();

	// The undo level of an edit records the entity's selection before the
	// edit as where an undo puts it back. A selection that moved since the
	// last edit to this entity, such as a click into another block, is set
	// first without an undo level, so the level records where it really was.
	const setSelectionBefore = useCallback(
		( selectionBefore: unknown ) => {
			if ( ! id || selectionBefore === undefined ) {
				return;
			}
			const current = (
				registry
					.select( coreStore )
					.getEntityRecordEdits( kind, name, id ) as
					{ selection?: unknown } | undefined
			 )?.selection;
			if ( ! isSameCaret( current, selectionBefore ) ) {
				editEntityRecord(
					kind,
					name,
					id,
					{ selection: selectionBefore },
					{ undoIgnore: true }
				);
			}
		},
		[ registry, kind, name, id, editEntityRecord ]
	);

	const blocks = useMemo( () => {
		if ( ! id ) {
			return undefined;
		}

		if ( editedBlocks ) {
			return editedBlocks;
		}

		if ( ! content || typeof content !== 'string' ) {
			return EMPTY_ARRAY;
		}

		// The cache validates the content and the registered block types, so
		// an entry parsed from other content — or before the block types were
		// registered, as happens when a record resolves while the editor's
		// assets are still loading — is re-parsed instead of adopted.
		let _blocks = getCachedBlocks( kind, name, id, content );

		if ( ! _blocks ) {
			_blocks = parse( content );
			setCachedBlocks( kind, name, id, content, _blocks );
		}

		return _blocks;
	}, [ kind, name, id, editedBlocks, content ] );

	const onChange = useCallback(
		(
			newBlocks: Array< Block >,
			options: EntityBlockEditorChangeOptions
		): Promise< unknown > | void => {
			const noChange = blocks === newBlocks;
			if ( noChange ) {
				return __unstableCreateUndoLevel();
			}
			const { selection, selectionBefore, ...rest } = options;
			setSelectionBefore( selectionBefore );

			// We create a new function here on every persistent edit
			// to make sure the edit makes the post dirty and creates
			// a new undo level.
			const edits = {
				selection,
				content: ( {
					blocks: blocksForSerialization = [],
				}: {
					blocks?: Array< Block >;
				} ) => __unstableSerializeAndClean( blocksForSerialization ),
				...updateFootnotesFromMeta( newBlocks, meta ),
			};

			editEntityRecord( kind, name, id, edits, {
				isCached: false,
				...rest,
			} );
		},
		[
			kind,
			name,
			id,
			blocks,
			meta,
			__unstableCreateUndoLevel,
			editEntityRecord,
			setSelectionBefore,
		]
	);

	const onInput = useCallback(
		(
			newBlocks: Array< Block >,
			options: EntityBlockEditorChangeOptions
		) => {
			const { selection, selectionBefore, ...rest } = options;
			setSelectionBefore( selectionBefore );
			const edits = {
				selection,
				...updateFootnotesFromMeta( newBlocks, meta ),
			};

			editEntityRecord( kind, name, id, edits, {
				isCached: true,
				...rest,
			} );
		},
		[ kind, name, id, meta, editEntityRecord, setSelectionBefore ]
	);

	return [ blocks, onInput, onChange ];
}
