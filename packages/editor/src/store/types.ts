import type { DataRegistry } from '@wordpress/data';
import type { EDITOR_SETTINGS_DEFAULTS } from './defaults';
import type { EditorIntent } from './constants';
import type dataviewsReducer from '../dataviews/store/reducer';
import type * as selectors from './selectors';
import type * as privateSelectors from './private-selectors';

export type RenderingMode = 'post-only' | 'template-locked';

export interface PostLockState {
	isLocked: boolean;
	isTakeover?: boolean | null;
	activePostLock?: string | boolean | null;
	user?: Record< string, unknown > | null;
}

export interface SavingState {
	pending?: boolean;
	options?: {
		isAutosave?: boolean;
		[ key: string ]: unknown;
	};
}

export interface DeletingState {
	pending?: boolean;
}

export interface TemplateState {
	isValid: boolean;
}

export interface InserterPanelInsertionPoint {
	rootClientId?: string;
	insertionIndex?: number;
	filterValue?: string;
	onSelect?: ( ...args: never[] ) => void;
	tab?: string;
	category?: string;
}

export type BlockInserterPanelState = boolean | InserterPanelInsertionPoint;

export interface ToggleRef {
	current: HTMLElement | null;
}

export interface BrowserBackup {
	id?: string | number;
	title?: { raw?: string; rendered?: string } | string;
	content?: { raw?: string; rendered?: string } | string;
	excerpt?: { raw?: string; rendered?: string } | string;
	date?: string;
	[ key: string ]: unknown;
}

export interface SelectedNoteState {
	noteId?: number;
	options?: Record< string, unknown >;
}

export type EditorSettings = typeof EDITOR_SETTINGS_DEFAULTS & {
	allowedMimeTypes?: Record< string, string > | null;
	maxUploadFileSize?: number;
	autosaveInterval?: number;
	localAutosaveInterval?: number;
	availableTemplates?: Record< string, string >;
	disablePostFormats?: boolean;
	postLock?: PostLockState;
	styles?: unknown[];
	defaultBlockName?: string;
	[ key: string ]: unknown;
};

export interface PostRecord {
	id?: number | string;
	wp_id?: number;
	type?: string;
	status?: string;
	link?: string;
	slug?: string;
	date?: string | null;
	modified?: string | null;
	featured_media?: number;
	password?: string;
	permalink_template?: string;
	template?: string;
	format?: string;
	title?: string | { raw?: string; rendered?: string };
	content?: string | { raw?: string; rendered?: string };
	excerpt?: string | { raw?: string; rendered?: string };
	blocks?: unknown[];
	meta?: Record< string, unknown >;
	_links?: Record<
		string,
		Array< { href?: string; count?: number; [ key: string ]: unknown } >
	>;
	[ key: string ]: unknown;
}

/** A post field change held as a proposal while suggesting. */
export interface PostFieldProposal {
	/** The post field, e.g. `excerpt` or `meta`. */
	attribute: string;
	/** The meta key, for a `meta` proposal. */
	key?: string;
	/** The field's value when the proposal was first made. */
	baseline: unknown;
	/** The proposed value. */
	proposed: unknown;
	/** The note the proposal is saved as, once saved. */
	commentId?: number;
	/** The proposed value that note holds. */
	noteValue?: unknown;
}

/** The post the suggest intent was chosen on. */
export interface EditorIntentPost {
	postType: string | null;
	postId: number | string | null;
}

export interface EditorState {
	postId: number | string | null;
	postType: string | null;
	templateId: string | null;
	saving: SavingState;
	deleting: DeletingState;
	postLock: PostLockState;
	template: TemplateState;
	postSavingLock: Record< string, boolean >;
	editorSettings: EditorSettings;
	postAutosavingLock: Record< string, boolean >;
	renderingMode: RenderingMode | string;
	canvasWidth: number | undefined;
	canvasHeight: number | undefined;
	physicalCanvasWidth: number | undefined;
	removedPanels: string[];
	blockInserterPanel: BlockInserterPanelState;
	inserterSidebarToggleRef: ToggleRef;
	listViewPanel: boolean;
	listViewToggleRef: ToggleRef;
	publishSidebarActive: boolean;
	stylesPath: string;
	showStylebook: boolean;
	revisionId: number | null;
	browserBackup: BrowserBackup | null;
	revisionPage: number;
	showRevisionDiff: boolean;
	selectedNote: SelectedNoteState;
	editorIntent: EditorIntent;
	editorIntentPost: EditorIntentPost | null;
	postFieldProposals: Record< string, PostFieldProposal >;
	hasSuggestionUndo: boolean;
	dataviews: ReturnType< typeof dataviewsReducer >;
}

export type EditorAction =
	| {
			type: 'EDIT_POST';
			edits: Record< string, unknown >;
	  }
	| {
			type: 'RESET_EDITOR_BLOCKS';
			shouldCreateUndoLevel?: boolean;
	  }
	| {
			type: 'SET_EDITED_POST';
			postId: number | string | null;
			postType: string | null;
	  }
	| {
			type: 'SET_CURRENT_TEMPLATE_ID';
			id: string | null;
	  }
	| {
			type: 'SET_TEMPLATE_VALIDITY';
			isValid: boolean;
	  }
	| {
			type: 'REQUEST_POST_UPDATE_START' | 'REQUEST_POST_UPDATE_FINISH';
			options?: SavingState[ 'options' ];
	  }
	| {
			type: 'REQUEST_POST_DELETE_START' | 'REQUEST_POST_DELETE_FINISH';
	  }
	| {
			type: 'UPDATE_POST_LOCK';
			lock: PostLockState;
	  }
	| {
			type: 'LOCK_POST_SAVING' | 'UNLOCK_POST_SAVING';
			lockName: string;
	  }
	| {
			type: 'LOCK_POST_AUTOSAVING' | 'UNLOCK_POST_AUTOSAVING';
			lockName: string;
	  }
	| {
			type: 'UPDATE_EDITOR_SETTINGS';
			settings: Partial< EditorSettings >;
	  }
	| {
			type: 'SET_RENDERING_MODE';
			mode: RenderingMode | string;
	  }
	| {
			type: 'SET_CANVAS_WIDTH';
			width: number | undefined;
	  }
	| {
			type: 'SET_CANVAS_HEIGHT';
			height: number | undefined;
	  }
	| {
			type: 'SET_PHYSICAL_CANVAS_WIDTH';
			width: number | undefined;
	  }
	| {
			type: 'REMOVE_PANEL';
			panelName: string;
	  }
	| {
			type: 'SET_IS_LIST_VIEW_OPENED';
			isOpen: boolean;
	  }
	| {
			type: 'SET_IS_INSERTER_OPENED';
			value: BlockInserterPanelState;
	  }
	| {
			type:
				| 'OPEN_PUBLISH_SIDEBAR'
				| 'CLOSE_PUBLISH_SIDEBAR'
				| 'TOGGLE_PUBLISH_SIDEBAR';
	  }
	| {
			type: 'SET_STYLES_PATH';
			path: string;
	  }
	| {
			type: 'RESET_STYLES_NAVIGATION';
	  }
	| {
			type: 'SET_SHOW_STYLEBOOK';
			show: boolean;
	  }
	| {
			type: 'SET_CURRENT_REVISION_ID';
			revisionId: number | null;
	  }
	| {
			type: 'VIEW_BROWSER_BACKUP';
			backup: BrowserBackup | null;
	  }
	| {
			type: 'SET_REVISION_PAGE';
			page: number;
	  }
	| {
			type: 'SET_SHOW_REVISION_DIFF';
			showDiff: boolean;
	  }
	| {
			type: 'SELECT_NOTE';
			noteId?: number;
			options?: Record< string, unknown >;
	  }
	| {
			type: string;
			[ key: string ]: unknown;
	  };

export interface SavePostOptions {
	isAutosave?: boolean;
	isPreview?: boolean;
	[ key: string ]: unknown;
}

export interface SavePostError {
	message?: string;
	code?: string;
	data?: {
		error?: { message?: string };
		status?: number;
		redirected?: boolean;
	};
}

export interface TemplateToRevert {
	type: string;
	id: string | number;
	origin?: string;
	source?: string;
	plugin?: string;
	has_theme_file?: boolean;
}

export interface TemplateItem {
	id: string | number;
	type: string;
	has_theme_file?: boolean;
	title?: string | { rendered?: string; raw?: string };
}

export interface RestorableFields {
	title?: string;
	content?: string;
	excerpt?: string;
	meta?: Record< string, unknown >;
}

type CurriedSelectors< S > = {
	[ K in keyof S ]: S[ K ] extends (
		state: EditorState,
		...args: infer A
	) => infer R
		? ( ...args: A ) => R
		: S[ K ] extends ( ...args: infer A ) => infer R
			? ( ...args: A ) => R
			: never;
};

export interface EditorThunkArgs {
	select: CurriedSelectors< typeof selectors & typeof privateSelectors >;
	dispatch: ( (
		action: EditorAction | ( ( args: EditorThunkArgs ) => unknown )
	) => void ) &
		Record< string, ( ...args: unknown[] ) => unknown >;
	registry: DataRegistry;
}
