import type { ReactNode } from 'react';
import type {
	SyncConfig,
	ConnectionStatusDisconnected,
	Y,
} from '@wordpress/sync';
import type {
	SelectionType,
	SelectionDirection,
} from './utils/crdt-user-selections';

export type { ConnectionStatus } from '@wordpress/sync';

export type ConnectionError = NonNullable<
	ConnectionStatusDisconnected[ 'error' ]
>;

/**
 * Options accepted by the `getViewConfig` selector.
 */
export interface GetViewConfigOptions {
	/**
	 * Subset of top-level config properties to request, as an array or a
	 * comma-separated string. When omitted, the full config is requested.
	 */
	fields?: string | string[];
}

/**
 * The fields registered on the server for an entity, as returned by the
 * `/wp/v2/entity-fields` route.
 */
export interface EntityFieldsConfig {
	kind: string;
	name: string;
	/**
	 * The serializable part of each field, in registration order.
	 */
	fields: Array< { id: string } & Record< string, any > >;
	/**
	 * The script modules providing the JavaScript parts of the fields, in
	 * registration order, with the ids of the fields each provides.
	 */
	script_modules: Array< { id: string; fields: string[] } >;
}

/**
 * The actions registered on the server for an entity, as returned by the
 * `/wp/v2/entity-actions` route.
 */
export interface EntityActionsConfig {
	kind: string;
	name: string;
	/**
	 * The serializable part of each action, in registration order.
	 */
	actions: Array< { id: string } & Record< string, any > >;
	/**
	 * The script modules providing the JavaScript parts of the actions, in
	 * registration order, with the ids of the actions each provides.
	 */
	script_modules: Array< { id: string; actions: string[] } >;
}

export interface AnyFunction {
	( ...args: any[] ): any;
}

/**
 * An index path from the root of the block tree to a specific block.
 *
 * For example, `[0, 1]` refers to `blocks[0].innerBlocks[1]`.
 *
 * These paths are "absolute" in that they start from the post content root
 * (not from the template root when "Show Template" mode is active).
 * Both the Yjs document and the block-editor store share the same tree
 * structure for post content blocks, so the same path can be used to
 * navigate either tree.
 */
export type AbsoluteBlockIndexPath = number[];

/**
 * Describes part of a visible selection in the editor. Namely, either a cursor
 * position within a block or a block entirely contained within a selection.
 *
 * This description covers multiple selection scenarios, each of which impacts
 * how the `attributeKey` and `offset` are set. These two parameters indicate
 * where in a RichText component the cursor sits and with which block attribute
 * that RichText component is associated.
 *
 *  - When a selection covers an entire block or covers multiple blocks, there
 *    is no associated RichText, so both of the parameters are unset.
 *
 *  - When a selection starts, ends, or is a simple position within a block,
 *    both parameters will be set accordingly.
 *
 *  - When a block is being inserted into a document, however, there are multiple
 *    stages determining which parameters are set.
 *
 *      1. A block is created in the data store, but has no appearance in the
 *         editor otherwise. Both parameters are unset.
 *
 *      2. The block has loaded into the editor and there is a RichText field,
 *         but editor focus hasn’t yet placed a browser selection inside it.
 *         Only the `attributeKey` is set.
 *
 *      3. The browser has focused into a RichText field and both parameters are set.
 *
 * Selections are thus dynamic because block creation itself loads through multiple
 * intermediate stages before someone is able to highlight, type, or modify text.
 *
 * This type is duplicated to avoid creating circular dependencies.
 * @see {import("@wordpress/block-editor/src/store/actions").WPBlockSelection}
 * @see {import("@wordpress/block-editor/src/store/selectors").WPBlockSelection}
 * @see {import("@wordpress/editor/src/store/selectors").WPBlockSelection}
 *
 * @todo Move this into a canonical types file which can be imported in separate
 *       packages without causing circular dependencies.
 */
export interface WPBlockSelection {
	/**
	 * The selection cursor (start or end) is found within this block.
	 * or this entire block is contained within a multi-block selection.
	 */
	clientId: string;

	/**
	 * When a selection cursor appears within a RichText component which
	 * maps back to a block’s attribute, e.g. a paragraph block’s `content`
	 * attribute, this will hold the attribute key for that associated
	 * block attribute.
	 *
	 * An attribute key is mostly the same as an attribute name, but in some
	 * circumstances, such as in a multiline attribute, there can be multiple
	 * RichText instances associated with a given attribute. The key will
	 * usually be the attribute name verbatim, but in these cases, an index
	 * will be appended to differentiate the multiple RichText instances
	 * associated with the array-like attribute.
	 *
	 * Technically, the `attributeKey` is the value stored in the DOM node
	 * for a RichText instance in the `data-wp-block-attribute-key` attribute.
	 * This “key” links the actual instance with the block attribute, provided
	 * by the `identifier` React prop when creating a `<RichText>` element.
	 */
	attributeKey?: string;

	/**
	 * When a selection cursor appears within a block, it can be found this
	 * many Unicode code points into the RichText component’s decoded text
	 * which is associated with the given attribute key.
	 */
	offset?: number;
}

export interface WPSelection {
	selectionEnd: WPBlockSelection;
	selectionStart: WPBlockSelection;
	initialPosition?: number | null;
}

/**
 * The position of the cursor.
 */
export type CursorPosition = {
	relativePosition: Y.RelativePosition;

	// Also store the absolute offset index of the cursor from the perspective
	// of the user who is updating the selection.
	//
	// Do not use this value directly, instead use `createAbsolutePositionFromRelativePosition()`
	// on relativePosition for the most up-to-date positioning.
	//
	// This is used because local Y.Text changes (e.g. adding or deleting a character)
	// can result in the same relative position if it is pinned to an unchanged
	// character. With both of these values as editor state, a change in perceived
	// position will always result in a redraw.
	absoluteOffset: number;

	// The sender's `WPBlockSelection.attributeKey` (e.g. `content` or
	// `body.0.cells.0.content`).
	attributeKey?: string;
};

export type SelectionNone = {
	// The user has not made a selection.
	type: SelectionType.None;
};

export type SelectionCursor = {
	// The user has a cursor position in a block with no text highlighted.
	// The block is derived on the receiver side by navigating up from the
	// resolved cursorPosition via Y.AbstractType.parent.
	type: SelectionType.Cursor;
	cursorPosition: CursorPosition;
};

export type SelectionInOneBlock = {
	// The user has highlighted text in a single block.
	// The block is derived on the receiver side by navigating up from the
	// resolved cursorStartPosition via Y.AbstractType.parent.
	type: SelectionType.SelectionInOneBlock;
	cursorStartPosition: CursorPosition;
	cursorEndPosition: CursorPosition;
	// The direction of the selection, indicating where the caret sits.
	selectionDirection?: SelectionDirection;
};

/**
 * One end of a multi-block selection. Uses SelectionCursor when the endpoint
 * lands inside a RichText field (character-level anchor) or SelectionWholeBlock
 * when the entire block is selected (block-slot anchor). The type discriminant
 * tells the receiver how to resolve this endpoint.
 */
export type SelectionEndpoint = SelectionCursor | SelectionWholeBlock;

export type SelectionInMultipleBlocks = {
	// The user's selection spans more than one block. Each endpoint is resolved
	// independently: text blocks carry a character-level CursorEndpoint while
	// blocks without a RichText field (or selected as whole blocks) carry a
	// WholeBlockEndpoint. Mixed combinations (e.g. paragraph → image) are valid.
	type: SelectionType.SelectionInMultipleBlocks;
	startEndpoint: SelectionEndpoint;
	endEndpoint: SelectionEndpoint;
	// The direction of the selection, indicating where the caret sits.
	selectionDirection?: SelectionDirection;
};

export type SelectionWholeBlock = {
	// The user has a non-text block selected, like an image block.
	// Uses a Y.RelativePosition pointing to the block in its parent Y.Array,
	// since there is no text cursor to navigate up from.
	type: SelectionType.WholeBlock;
	blockPosition: Y.RelativePosition;
};

export type SelectionState =
	| SelectionNone
	| SelectionCursor
	| SelectionInOneBlock
	| SelectionInMultipleBlocks
	| SelectionWholeBlock;

export interface ResolvedSelection {
	richTextOffset: number | null;
	localClientId: string | null;

	// Identifier of the RichText attribute within the block, e.g.:
	// - `content` on a core/paragraph block
	// - `citation` on a quote block
	// - a dot path into a nested attribute like `body.0.cells.0.content` for a
	//   core/table cell.
	// Set to `null` for WholeBlock selections.
	attributeKey: string | null;
}

/**
 * The props of `EntityProvider`.
 */
export interface EntityProviderProps {
	/**
	 * The entity kind.
	 */
	kind: string;
	/**
	 * The entity name.
	 */
	type: string;
	/**
	 * The entity ID.
	 */
	id?: number | string;
	/**
	 * Optional revision ID. When set, `useEntityProp` reads from the revision
	 * record instead of the current entity. Applies only to this entity, not
	 * to others rendered within it.
	 */
	revisionId?: number | string;
	/**
	 * The children to wrap.
	 */
	children?: ReactNode;
}

declare global {
	interface Window {
		_wpCollaborationDisabledPostTypes?: unknown;
	}
}

/**
 * A transient edit derived from the record, such as the parsed blocks.
 */
export interface TransientEditConfig {
	read: ( record: Record< string, unknown > ) => unknown;
	write: ( record: Record< string, unknown > ) => Record< string, unknown >;
}

/**
 * The fields of a record that an entity's `getTitle` reads.
 */
export interface EntityTitleRecord {
	id?: string | number;
	name?: string;
	slug?: string;
	title?: string | { rendered?: string };
	[ key: string ]: unknown;
}

/**
 * The configuration of an entity.
 */
export interface EntityConfig {
	name: string;
	kind: string;
	label?: string;
	key?: string | false;
	baseURL: string;
	baseURLParams?: Record< string, unknown >;
	plural?: string;
	rawAttributes?: ReadonlyArray< string >;
	transientEdits?: Record< string, boolean | TransientEditConfig >;
	mergedEdits?: Record< string, boolean >;
	supportsPagination?: boolean;
	getTitle?: ( record: EntityTitleRecord ) => string | undefined;
	getRevisionsUrl?: (
		parentId: string | number,
		revisionId?: string | number
	) => string;
	__unstablePrePersist?: (
		persistedRecord: Record< string, unknown > | undefined,
		edits: Record< string, unknown >
	) => Promise< Record< string, unknown > >;
	__unstable_rest_base?: string;
	revisionKey?: string;
	syncConfig?: SyncConfig;
	meta?: Record< string, unknown >;
}

/**
 * A function to call instead of `apiFetch()`, such as a batch's `add`.
 */
export type EntityRecordFetch = ( options: {
	path: string;
	method?: string;
	data?: unknown;
} ) => Promise< unknown >;

/**
 * Options of `editEntityRecord`.
 */
export interface EditEntityRecordOptions {
	/**
	 * Whether to ignore the edit in undo history or not.
	 */
	undoIgnore?: boolean;
	/**
	 * Whether the edit is transient (e.g. typing). Transient edits are staged
	 * and eventually merged into the preceding undo level instead of creating
	 * a new one.
	 */
	isCached?: boolean;
}

/**
 * Options of `deleteEntityRecord`.
 */
export interface DeleteEntityRecordOptions {
	/**
	 * Internal use only. Function to call instead of `apiFetch()`. Must return
	 * a promise.
	 */
	__unstableFetch?: EntityRecordFetch;
	/**
	 * If false, this action suppresses all the exceptions. Defaults to false.
	 */
	throwOnError?: boolean;
}

/**
 * Options of `saveEntityRecord`.
 */
export interface SaveEntityRecordOptions extends DeleteEntityRecordOptions {
	/**
	 * Whether this is an autosave.
	 */
	isAutosave?: boolean;
}

/**
 * The actions a `__experimentalBatch` request can call.
 */
export interface BatchActions {
	saveEntityRecord: (
		kind: string,
		name: string,
		record: object,
		options?: SaveEntityRecordOptions
	) => Promise< RestRecord | undefined >;
	saveEditedEntityRecord: (
		kind: string,
		name: string,
		recordId?: string | number,
		options?: SaveEntityRecordOptions
	) => Promise< RestRecord | undefined >;
	deleteEntityRecord: (
		kind: string,
		name: string,
		recordId: string | number,
		query?: Record< string, unknown > | null,
		options?: DeleteEntityRecordOptions
	) => Promise< unknown >;
}

/**
 * A request of a `__experimentalBatch` call.
 */
export type BatchRequest = ( api: BatchActions ) => unknown;

/**
 * The resolved results of the requests of a `__experimentalBatch` call.
 */
export type BatchResults< Requests extends Array< BatchRequest > > = {
	[ Index in keyof Requests ]: Awaited< ReturnType< Requests[ Index ] > >;
};

/**
 * A record received from the REST API.
 */
export type RestRecord = Record< string, unknown > & {
	_links?: RestLinks;
};

/**
 * The links of a REST API record that core data reads.
 */
export interface RestLinks {
	self?: Array< {
		href?: string;
		targetHints?: { allow?: ReadonlyArray< string > };
	} >;
	'version-history'?: Array< { href?: string } >;
	'wp:user-global-styles'?: Array< { href?: string } >;
	[ relation: string ]: unknown;
}
