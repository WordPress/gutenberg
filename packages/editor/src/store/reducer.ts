import { combineReducers } from '@wordpress/data';
import { EDITOR_SETTINGS_DEFAULTS } from './defaults';
import dataviewsReducer from '../dataviews/store/reducer';
import type { EditorIntent } from './constants';
import type {
	BlockInserterPanelState,
	BrowserBackup,
	DeletingState,
	EditorAction,
	EditorIntentPost,
	EditorSettings,
	PostFieldProposal,
	PostLockState,
	RenderingMode,
	SavingState,
	SelectedNoteState,
	TemplateState,
	ToggleRef,
} from './types';

/**
 * Returns a post attribute value, flattening nested rendered content using its
 * raw value in place of its original object form.
 *
 * @param {*} value Original value.
 *
 * @return {*} Raw value.
 */
export function getPostRawValue( value: unknown ): unknown {
	if ( value && 'object' === typeof value && 'raw' in value ) {
		return value.raw;
	}

	return value;
}

/**
 * Returns true if the two object arguments have the same keys, or false
 * otherwise.
 *
 * @param {Object} a First object.
 * @param {Object} b Second object.
 *
 * @return {boolean} Whether the two objects have the same keys.
 */
export function hasSameKeys(
	a: Record< string, unknown >,
	b: Record< string, unknown >
): boolean {
	const keysA = Object.keys( a ).sort();
	const keysB = Object.keys( b ).sort();
	return (
		keysA.length === keysB.length &&
		keysA.every( ( key, index ) => keysB[ index ] === key )
	);
}

/**
 * Returns true if, given the currently dispatching action and the previously
 * dispatched action, the two actions are editing the same post property, or
 * false otherwise.
 *
 * @param {Object} action         Currently dispatching action.
 * @param {Object} previousAction Previously dispatched action.
 *
 * @return {boolean} Whether actions are updating the same post property.
 */
export function isUpdatingSamePostProperty(
	action: EditorAction,
	previousAction: EditorAction
): boolean {
	return (
		action.type === 'EDIT_POST' &&
		hasSameKeys(
			action.edits as Record< string, unknown >,
			( previousAction as { edits: Record< string, unknown > } ).edits
		)
	);
}

/**
 * Returns true if, given the currently dispatching action and the previously
 * dispatched action, the two actions are modifying the same property such that
 * undo history should be batched.
 *
 * @param {Object} action         Currently dispatching action.
 * @param {Object} previousAction Previously dispatched action.
 *
 * @return {boolean} Whether to overwrite present state.
 */
export function shouldOverwriteState(
	action: EditorAction,
	previousAction?: EditorAction
): boolean {
	if ( action.type === 'RESET_EDITOR_BLOCKS' ) {
		return ! action.shouldCreateUndoLevel;
	}

	if ( ! previousAction || action.type !== previousAction.type ) {
		return false;
	}

	return isUpdatingSamePostProperty( action, previousAction );
}

export function postId(
	state: number | string | null = null,
	action: EditorAction
): number | string | null {
	switch ( action.type ) {
		case 'SET_EDITED_POST':
			return action.postId as number | string | null;
	}

	return state;
}

export function templateId(
	state: string | null = null,
	action: EditorAction
): string | null {
	switch ( action.type ) {
		case 'SET_CURRENT_TEMPLATE_ID':
			return action.id as string | null;
	}

	return state;
}

export function postType(
	state: string | null = null,
	action: EditorAction
): string | null {
	switch ( action.type ) {
		case 'SET_EDITED_POST':
			return action.postType as string | null;
	}

	return state;
}

/**
 * Reducer returning whether the post blocks match the defined template or not.
 *
 * @param {Object} state  Current state.
 * @param {Object} action Dispatched action.
 *
 * @return {boolean} Updated state.
 */
export function template(
	state: TemplateState = { isValid: true },
	action: EditorAction
): TemplateState {
	switch ( action.type ) {
		case 'SET_TEMPLATE_VALIDITY':
			return {
				...state,
				isValid: action.isValid as boolean,
			};
	}

	return state;
}

/**
 * Reducer returning current network request state (whether a request to
 * the WP REST API is in progress, successful, or failed).
 *
 * @param {Object} state  Current state.
 * @param {Object} action Dispatched action.
 *
 * @return {Object} Updated state.
 */
export function saving(
	state: SavingState = {},
	action: EditorAction
): SavingState {
	switch ( action.type ) {
		case 'REQUEST_POST_UPDATE_START':
		case 'REQUEST_POST_UPDATE_FINISH':
			return {
				pending: action.type === 'REQUEST_POST_UPDATE_START',
				options: ( action.options as SavingState[ 'options' ] ) || {},
			};
	}

	return state;
}

/**
 * Reducer returning deleting post request state.
 *
 * @param {Object} state  Current state.
 * @param {Object} action Dispatched action.
 *
 * @return {Object} Updated state.
 */
export function deleting(
	state: DeletingState = {},
	action: EditorAction
): DeletingState {
	switch ( action.type ) {
		case 'REQUEST_POST_DELETE_START':
		case 'REQUEST_POST_DELETE_FINISH':
			return {
				pending: action.type === 'REQUEST_POST_DELETE_START',
			};
	}

	return state;
}

/**
 * Reducer returning the post lock status.
 *
 * @param {PostLockState} state  Current state.
 * @param {Object}        action Dispatched action.
 *
 * @return {PostLockState} Updated state.
 */
export function postLock(
	state: PostLockState = { isLocked: false },
	action: EditorAction
): PostLockState {
	switch ( action.type ) {
		case 'UPDATE_POST_LOCK':
			return action.lock as PostLockState;
	}

	return state;
}

/**
 * Post saving lock.
 *
 * When post saving is locked, the post cannot be published or updated.
 *
 * @param {PostLockState} state  Current state.
 * @param {Object}        action Dispatched action.
 *
 * @return {PostLockState} Updated state.
 */
export function postSavingLock(
	state: Record< string, boolean > = {},
	action: EditorAction
): Record< string, boolean > {
	switch ( action.type ) {
		case 'LOCK_POST_SAVING':
			return { ...state, [ action.lockName as string ]: true };

		case 'UNLOCK_POST_SAVING': {
			const {
				[ action.lockName as string ]: removedLockName,
				...restState
			} = state;
			return restState;
		}
	}
	return state;
}

/**
 * Post autosaving lock.
 *
 * When post autosaving is locked, the post will not autosave.
 *
 * @param {PostLockState} state  Current state.
 * @param {Object}        action Dispatched action.
 *
 * @return {PostLockState} Updated state.
 */
export function postAutosavingLock(
	state: Record< string, boolean > = {},
	action: EditorAction
): Record< string, boolean > {
	switch ( action.type ) {
		case 'LOCK_POST_AUTOSAVING':
			return { ...state, [ action.lockName as string ]: true };

		case 'UNLOCK_POST_AUTOSAVING': {
			const {
				[ action.lockName as string ]: removedLockName,
				...restState
			} = state;
			return restState;
		}
	}
	return state;
}

/**
 * Reducer returning the post editor setting.
 *
 * @param {Object} state  Current state.
 * @param {Object} action Dispatched action.
 *
 * @return {Object} Updated state.
 */
export function editorSettings(
	state: EditorSettings = EDITOR_SETTINGS_DEFAULTS,
	action: EditorAction
): EditorSettings {
	switch ( action.type ) {
		case 'UPDATE_EDITOR_SETTINGS':
			return {
				...state,
				...( action.settings as Partial< EditorSettings > ),
			};
	}

	return state;
}

export function renderingMode(
	state: RenderingMode | string = 'post-only',
	action: EditorAction
): RenderingMode | string {
	switch ( action.type ) {
		case 'SET_RENDERING_MODE':
			return action.mode as RenderingMode | string;
	}

	return state;
}

/**
 * Reducer for the canvas width.
 *
 * @param {number} state  Current state.
 * @param {Object} action Dispatched action.
 * @return {number} Updated state.
 */
export function canvasWidth(
	state: number | undefined = undefined,
	action: EditorAction
): number | undefined {
	switch ( action.type ) {
		case 'SET_CANVAS_WIDTH':
			return action.width as number | undefined;
	}
	return state;
}

/**
 * Reducer for the calculated canvas height.
 *
 * @param {number|undefined} state  Current state.
 * @param {Object}           action Dispatched action.
 * @return {number|undefined} Updated state.
 */
export function canvasHeight(
	state: number | undefined = undefined,
	action: EditorAction
): number | undefined {
	switch ( action.type ) {
		case 'SET_CANVAS_HEIGHT':
			return action.height as number | undefined;
	}
	return state;
}

/**
 * Reducer for the measured canvas width.
 *
 * @param {number|undefined} state  Current state.
 * @param {Object}           action Dispatched action.
 * @return {number|undefined} Updated state.
 */
export function physicalCanvasWidth(
	state: number | undefined = undefined,
	action: EditorAction
): number | undefined {
	if ( action.type === 'SET_PHYSICAL_CANVAS_WIDTH' ) {
		return action.width as number | undefined;
	}
	return state;
}

/**
 * Reducer storing the list of all programmatically removed panels.
 *
 * @param {Array}  state  Current state.
 * @param {Object} action Action object.
 *
 * @return {Array} Updated state.
 */
export function removedPanels(
	state: string[] = [],
	action: EditorAction
): string[] {
	switch ( action.type ) {
		case 'REMOVE_PANEL':
			if ( ! state.includes( action.panelName as string ) ) {
				return [ ...state, action.panelName as string ];
			}
	}

	return state;
}

/**
 * Reducer to set the block inserter panel open or closed.
 *
 * Note: this reducer interacts with the list view panel reducer
 * to make sure that only one of the two panels is open at the same time.
 *
 * @param {Object} state  Current state.
 * @param {Object} action Dispatched action.
 */
export function blockInserterPanel(
	state: BlockInserterPanelState = false,
	action: EditorAction
): BlockInserterPanelState {
	switch ( action.type ) {
		case 'SET_IS_LIST_VIEW_OPENED':
			return action.isOpen ? false : state;
		case 'SET_IS_INSERTER_OPENED':
			return action.value as BlockInserterPanelState;
	}
	return state;
}

/**
 * Reducer to set the list view panel open or closed.
 *
 * Note: this reducer interacts with the inserter panel reducer
 * to make sure that only one of the two panels is open at the same time.
 *
 * @param {Object} state  Current state.
 * @param {Object} action Dispatched action.
 */
export function listViewPanel(
	state: boolean = false,
	action: EditorAction
): boolean {
	switch ( action.type ) {
		case 'SET_IS_INSERTER_OPENED':
			return action.value ? false : state;
		case 'SET_IS_LIST_VIEW_OPENED':
			return action.isOpen as boolean;
	}
	return state;
}

/**
 * This reducer does nothing aside initializing a ref to the list view toggle.
 * We will have a unique ref per "editor" instance.
 *
 * @param {Object} state
 * @return {Object} Reference to the list view toggle button.
 */
export function listViewToggleRef(
	state: ToggleRef = { current: null }
): ToggleRef {
	return state;
}

/**
 * This reducer does nothing aside initializing a ref to the inserter sidebar toggle.
 * We will have a unique ref per "editor" instance.
 *
 * @param {Object} state
 * @return {Object} Reference to the inserter sidebar toggle button.
 */
export function inserterSidebarToggleRef(
	state: ToggleRef = { current: null }
): ToggleRef {
	return state;
}

export function publishSidebarActive(
	state: boolean = false,
	action: EditorAction
): boolean {
	switch ( action.type ) {
		case 'OPEN_PUBLISH_SIDEBAR':
			return true;
		case 'CLOSE_PUBLISH_SIDEBAR':
			return false;
		case 'TOGGLE_PUBLISH_SIDEBAR':
			return ! state;
	}
	return state;
}

/**
 * Reducer for the current global styles navigation path.
 *
 * @param {string} state  Current state.
 * @param {Object} action Dispatched action.
 * @return {string} Updated state.
 */
export function stylesPath(
	state: string = '/',
	action: EditorAction
): string {
	switch ( action.type ) {
		case 'SET_STYLES_PATH':
			return action.path as string;
		case 'RESET_STYLES_NAVIGATION':
			return '/';
	}
	return state;
}

/**
 * Reducer for whether the stylebook is visible.
 *
 * @param {boolean} state  Current state.
 * @param {Object}  action Dispatched action.
 * @return {boolean} Updated state.
 */
export function showStylebook(
	state: boolean = false,
	action: EditorAction
): boolean {
	switch ( action.type ) {
		case 'SET_SHOW_STYLEBOOK':
			return action.show as boolean;
		case 'RESET_STYLES_NAVIGATION':
			return false;
	}
	return state;
}

/**
 * Reducer for the revisions preview mode.
 * Stores the current revision ID, or null if not in revisions mode.
 *
 * @param {number|null} state  Current revision ID.
 * @param {Object}      action Dispatched action.
 * @return {number|null} Updated state.
 */
export function revisionId(
	state: number | null = null,
	action: EditorAction
): number | null {
	switch ( action.type ) {
		case 'SET_CURRENT_REVISION_ID':
			return action.revisionId as number | null;
	}
	return state;
}

/**
 * Reducer for the browser backup shown in the revisions view, shaped like a
 * revision, or null when it isn't shown.
 *
 * @param {Object|null} state  Current backup.
 * @param {Object}      action Dispatched action.
 * @return {Object|null} Updated state.
 */
export function browserBackup(
	state: BrowserBackup | null = null,
	action: EditorAction
): BrowserBackup | null {
	switch ( action.type ) {
		case 'VIEW_BROWSER_BACKUP':
			return action.backup as BrowserBackup | null;
		case 'SET_CURRENT_REVISION_ID':
			return null;
	}
	return state;
}

/**
 * Reducer for the current revisions page number.
 *
 * @param {number} state  Current page number.
 * @param {Object} action Dispatched action.
 * @return {number} Updated state.
 */
export function revisionPage(
	state: number = 1,
	action: EditorAction
): number {
	switch ( action.type ) {
		case 'SET_REVISION_PAGE':
			return action.page as number;
		case 'SET_CURRENT_REVISION_ID':
			if ( ! action.revisionId ) {
				return 1;
			}
			return state;
	}
	return state;
}

/**
 * Reducer for whether the revision diff is shown.
 * Resets to true when entering/exiting revisions mode.
 *
 * @param {boolean} state  Current state.
 * @param {Object}  action Dispatched action.
 * @return {boolean} Updated state.
 */
export function showRevisionDiff(
	state: boolean = true,
	action: EditorAction
): boolean {
	switch ( action.type ) {
		case 'SET_SHOW_REVISION_DIFF':
			return action.showDiff as boolean;
		case 'SET_CURRENT_REVISION_ID':
			// Reset during the exit.
			return ! action.revisionId ? true : state;
	}
	return state;
}

/**
 * Reducer returning the currently selected note and its options.
 *
 * @param {Object} state  Current state.
 * @param {Object} action Dispatched action.
 * @return {Object} Updated state.
 */
export function selectedNote(
	state: SelectedNoteState = {},
	action: EditorAction
): SelectedNoteState {
	switch ( action.type ) {
		case 'SELECT_NOTE':
			return {
				noteId: action.noteId as number | undefined,
				options: action.options as
					Record< string, unknown > | undefined,
			};
	}
	return state;
}

/**
 * Reducer returning the editor intent the user last chose (`edit`,
 * `suggest`). What the editor is in on the current entity is derived from it
 * by `getEffectiveEditorIntent`.
 * The intent is intentionally session-scoped: it lives in the editor
 * store, not in the preferences store, so reloading the editor always
 * returns to the default `edit` intent. Persisting suggest across
 * reloads is undesirable — it surprises the user and is the wrong default
 * for most sessions.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 * @return Updated state.
 */
export function editorIntent(
	state: EditorIntent = 'edit',
	action: EditorAction
): EditorIntent {
	switch ( action.type ) {
		case 'SET_EDITOR_INTENT':
			return action.intent as EditorIntent;
	}
	return state;
}

/**
 * Reducer returning the post the suggest intent was chosen on, or null while
 * editing. Suggesting belongs to that post: on any other entity (a template
 * opened from it, another post) the editor is editing, and suggesting again
 * once it returns. See `getEffectiveEditorIntent`.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 * @return Updated state.
 */
export function editorIntentPost(
	state: EditorIntentPost | null = null,
	action: EditorAction
): EditorIntentPost | null {
	switch ( action.type ) {
		case 'SET_EDITOR_INTENT':
			return action.intent === 'suggest'
				? {
						postType: ( action.postType as string | null ) ?? null,
						postId:
							( action.postId as number | string | null ) ?? null,
					}
				: null;
	}
	return state;
}

/**
 * Whether Suggest mode holds a suggestion that Undo would withdraw. Such a
 * suggestion never reaches the core-data history (an attribute suggestion
 * lives in the overlay while the block stays at its baseline), so history
 * alone would leave the Undo button inert. Kept current by the suggestion
 * undo guard.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 * @return Updated state.
 */
export function hasSuggestionUndo(
	state: boolean = false,
	action: EditorAction
): boolean {
	switch ( action.type ) {
		case 'SET_HAS_SUGGESTION_UNDO':
			return !! action.hasSuggestionUndo;
	}
	return state;
}

/**
 * Post field proposals made while suggesting, keyed by proposal id (the post
 * field, or `meta.<key>` for a meta key). Each holds the value the field had
 * when the proposal was first made (`baseline`) and the proposed value. They
 * are in-memory only: the record a reviewer acts on is the note each one is
 * saved as. Cleared when another post is edited.
 *
 * @param state  Current state.
 * @param action Dispatched action.
 * @return Updated state.
 */
export function postFieldProposals(
	state: Record< string, PostFieldProposal > = {},
	action: EditorAction
): Record< string, PostFieldProposal > {
	switch ( action.type ) {
		case 'SET_POST_FIELD_PROPOSAL':
			return {
				...state,
				[ action.id as string ]: action.proposal as PostFieldProposal,
			};
		case 'CLEAR_POST_FIELD_PROPOSAL': {
			const id = action.id as string;
			if ( ! ( id in state ) ) {
				return state;
			}
			const { [ id ]: _removed, ...rest } = state;
			return rest;
		}
		case 'SET_EDITED_POST':
			return Object.keys( state ).length ? {} : state;
	}
	return state;
}

export default combineReducers( {
	postId,
	postType,
	templateId,
	saving,
	deleting,
	postLock,
	template,
	postSavingLock,
	editorSettings,
	postAutosavingLock,
	renderingMode,
	canvasWidth,
	canvasHeight,
	physicalCanvasWidth,
	removedPanels,
	blockInserterPanel,
	inserterSidebarToggleRef,
	listViewPanel,
	listViewToggleRef,
	publishSidebarActive,
	stylesPath,
	showStylebook,
	revisionId,
	browserBackup,
	revisionPage,
	showRevisionDiff,
	selectedNote,
	editorIntent,
	editorIntentPost,
	hasSuggestionUndo,
	postFieldProposals,
	dataviews: dataviewsReducer,
} );
