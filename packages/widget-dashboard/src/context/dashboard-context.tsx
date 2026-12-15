import fastDeepEqual from 'fast-deep-equal/es6/index.js';
import type { ReactNode } from 'react';
import { debounce, useEvent } from '@wordpress/compose';
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
} from '@wordpress/element';
import type {
	ResolveWidgetModule,
	WidgetType,
} from '@wordpress/widget-primitives';
import { canonicalizeLayout } from '../utils/canonicalize-layout';
import { DEFAULT_GRID } from '../utils/default-grid';
import { enforceLayoutPolicy } from '../utils/enforce-layout-policy';
import { normalizeGridSettings } from '../utils/normalize-grid-settings';
import {
	resolveDashboardColumns,
	resolveDashboardMinColumnWidth,
} from '../utils/resolve-dashboard-column-count/resolve-dashboard-column-count';
import { DEFAULT_ROW_HEIGHT } from '../utils/row-height-presets';
import { createPendingActionsMap } from '../utils/pending-actions-map';
import type { PendingActionsMap } from '../utils/pending-actions-map';
import { createRuntimeActionsMap } from '../utils/runtime-actions-map';
import type { RuntimeActionsMap } from '../utils/runtime-actions-map';
import { useDashboardPolicy } from '../components/dashboard-policy';
import { WIDGET_DASHBOARD_COLUMN_STEPS } from '../types';
import type {
	CanPerformDashboardOperation,
	WidgetGridSettings,
	DashboardWidget,
} from '../types';

/*
 * Validates the host's column policy and hands it to the surface: the
 * `@wordpress/grid` surface measures its own width and resolves the count.
 * The default steps only apply when the host set no count and no floor.
 */
function resolveGridSettings(
	settings: WidgetGridSettings
): WidgetGridSettings {
	const normalized = normalizeGridSettings( settings, DEFAULT_ROW_HEIGHT );
	const minColumnWidth = resolveDashboardMinColumnWidth(
		normalized.minColumnWidth
	);
	const columns = resolveDashboardColumns(
		normalized.columns,
		minColumnWidth
	);

	return {
		...normalized,
		columns:
			columns === undefined && minColumnWidth === undefined
				? WIDGET_DASHBOARD_COLUMN_STEPS
				: columns,
		minColumnWidth,
	};
}

const DEFAULT_RESOLVE_WIDGET_MODULE: ResolveWidgetModule = ( moduleId ) =>
	import( /* webpackIgnore: true */ /* @vite-ignore */ moduleId );

/**
 * Inline widget-instance edits stage live, then publish once the user pauses.
 * A single global timer, so editing several widgets settles into one save.
 */
const AUTO_SAVE_DELAY_MS = 5000;

/**
 * Rich state distributed to every compound component inside `WidgetDashboard`.
 * Internal — compounds reach the full state via `useDashboardInternalContext()`.
 *
 * `layout`/`onLayoutChange` here operate on the staging layer, not the
 * committed props. Mutations from compound children stay in staging until
 * `commit` publishes them on the consumer.
 */
interface InternalDashboardContextValue {
	widgetTypes: WidgetType[];
	isResolvingWidgetTypes: boolean;
	layout: DashboardWidget[];
	onLayoutChange: ( layout: DashboardWidget[] ) => void;
	onLayoutReset?: () => void;
	gridSettings: WidgetGridSettings;

	/**
	 * Publishes the staged layout when it differs from the committed
	 * prop. By default also exits edit mode; pass `{ exitEditMode: false }`
	 * for inline auto-saves that keep the current mode.
	 */
	commit: ( options?: CommitOptions ) => void;

	/**
	 * Reverts the staged layout and exits edit mode.
	 */
	cancel: () => void;

	/**
	 * Debounced auto-save for inline widget-instance edits. Controls call it
	 * after staging a change; a single global timer publishes once the edits
	 * settle. The settings drawer does not use it (it commits on Save).
	 */
	scheduleAutoSave: () => void;

	/**
	 * Publishes any pending auto-save immediately. Called when leaving the
	 * inline surface (opening the drawer, entering customize) so staged inline
	 * edits do not commingle with the drawer's explicit-save flow.
	 */
	flushAutoSave: () => void;

	hasUncommittedChanges: boolean;
	editMode: boolean;
	onEditChange?: ( next: boolean ) => void;
	resolveWidgetModule: ResolveWidgetModule;

	/**
	 * Resolved policy. Every compound asks here, never the policy provider,
	 * so further policy sources compose at this single point.
	 */
	canPerform: CanPerformDashboardOperation;

	/**
	 * The actions each mounted instance declares at runtime.
	 */
	runtimeActions: RuntimeActionsMap;

	/**
	 * The callback actions of each instance still settling.
	 */
	pendingActions: PendingActionsMap;
}

const ALLOW_EVERY_OPERATION: CanPerformDashboardOperation = () => true;

interface CommitOptions {
	exitEditMode?: boolean;
}

const Context = createContext< InternalDashboardContextValue | null >( null );

/**
 * Compound-internal hook — exposes the full provider state.
 * Not part of the public API; lives in the same module
 * so compound components can reach the state directly.
 */
export function useDashboardInternalContext(): InternalDashboardContextValue {
	const ctx = useContext( Context );
	if ( ! ctx ) {
		throw new Error(
			'Dashboard compound used outside a WidgetDashboard subtree.'
		);
	}
	return ctx;
}

interface ProviderProps {
	widgetTypes: WidgetType[];
	isResolvingWidgetTypes?: boolean;
	layout: DashboardWidget[];

	/**
	 * Fired on commit when the staged layout differs from `layout`.
	 */
	onLayoutChange: ( layout: DashboardWidget[] ) => void;

	/**
	 * Optional reset action surfaced by the bundled `Actions`.
	 */
	onLayoutReset?: () => void;

	editMode?: boolean;
	onEditChange?: ( next: boolean ) => void;

	/**
	 * Overrides the default `import()` resolution of
	 * `WidgetType.renderModule`.
	 */
	resolveWidgetModule?: ResolveWidgetModule;

	gridSettings?: WidgetGridSettings;

	children: ReactNode;
}

/**
 * Provider for the dashboard's staging layer. Owns the staging copy of
 * `layout`; `commit` publishes it when it differs from the committed
 * prop, `cancel` reverts it.
 *
 * Staging re-syncs from the committed prop on prop change. In-flight
 * edits are dropped silently when an external update (cross-tab commit,
 * reset, websocket push) lands. Consumers that cannot tolerate this
 * loss should mediate the prop updates before forwarding them here.
 *
 * @param {ProviderProps} props Component props.
 */
export function WidgetDashboardProvider( {
	widgetTypes,
	isResolvingWidgetTypes = false,
	layout: committedLayout,
	onLayoutChange,
	onLayoutReset,
	editMode = false,
	onEditChange,
	resolveWidgetModule = DEFAULT_RESOLVE_WIDGET_MODULE,
	gridSettings: committedGridSettings = DEFAULT_GRID,
	children,
}: ProviderProps ): React.ReactNode {
	const [ stagingLayout, setStagingLayout ] =
		useState< DashboardWidget[] >( committedLayout );
	const [ runtimeActions ] = useState( createRuntimeActionsMap );
	const [ pendingActions ] = useState( createPendingActionsMap );

	const policy = useDashboardPolicy();

	// Normalized once, so every surface reads a boolean: an `undefined`
	// answer denies everywhere instead of hiding the controls while the grid
	// still lets the tile drag and resize.
	const canPerform = useMemo< CanPerformDashboardOperation >(
		() =>
			policy
				? ( request ) => !! policy( request )
				: ALLOW_EVERY_OPERATION,
		[ policy ]
	);

	// Every mutation stages through here, diffed against the current
	// staging so every change the policy denies is re-asserted before it
	// lands: what the interface hides, the staging layer rejects. Without
	// a policy there is nothing to enforce, and staging stays byte-equal
	// to what the trigger wrote.
	const stageLayout = useCallback(
		( next: DashboardWidget[] ) => {
			setStagingLayout( ( previous ) =>
				canPerform === ALLOW_EVERY_OPERATION
					? next
					: enforceLayoutPolicy( {
							previous,
							next,
							canPerform,
							widgetTypes,
						} )
			);
		},
		[ canPerform, widgetTypes ]
	);

	// External change in `layout` (consumer-side reset, cross-tab sync,
	// websocket push, etc.) drops any in-flight staging edits without
	// surfacing a warning. See the provider JSDoc for the trade-off.
	useEffect( () => {
		setStagingLayout( committedLayout );
	}, [ committedLayout ] );

	const gridSettings = useMemo(
		() => resolveGridSettings( committedGridSettings ),
		[ committedGridSettings ]
	);

	const hasLayoutChanges = useMemo(
		() =>
			! fastDeepEqual(
				canonicalizeLayout( committedLayout ),
				canonicalizeLayout( stagingLayout )
			),
		[ committedLayout, stagingLayout ]
	);

	const hasUncommittedChanges = hasLayoutChanges;

	const commit = useCallback(
		( options?: CommitOptions ) => {
			if ( hasLayoutChanges ) {
				onLayoutChange( canonicalizeLayout( stagingLayout ) );
			}

			if ( options?.exitEditMode !== false ) {
				onEditChange?.( false );
			}
		},
		[ hasLayoutChanges, onLayoutChange, stagingLayout, onEditChange ]
	);

	// Auto-save for inline edits.
	// A single debounced timer publishes through `useEvent`, so it always
	// reads the latest `commit` (and so the current staging) without
	// resetting on staging re-renders.
	const publishAutoSave = useEvent( () => commit( { exitEditMode: false } ) );

	const scheduleAutoSave = useMemo(
		() => debounce( publishAutoSave, AUTO_SAVE_DELAY_MS ),
		[ publishAutoSave ]
	);

	const flushAutoSave = useCallback(
		() => scheduleAutoSave.flush(),
		[ scheduleAutoSave ]
	);

	// Entering customize flushes any pending inline save first, so it does not
	// commingle with the layout edit flow.
	useEffect( () => {
		if ( ! editMode ) {
			return;
		}

		scheduleAutoSave.flush();
	}, [ editMode, scheduleAutoSave ] );

	// Flush, not cancel, on unmount: an edit still inside the debounce window
	// must persist when the user navigates away from the dashboard.
	useEffect( () => () => scheduleAutoSave.flush(), [ scheduleAutoSave ] );

	// `useEvent`: the reset flow awaits before cancelling, so this must
	// revert to the layout as it is by then, not as it was at creation.
	const cancel = useEvent( () => {
		setStagingLayout( committedLayout );
		onEditChange?.( false );
	} );

	useEffect( () => {
		if (
			stagingLayout.length === 0 &&
			canPerform( { operation: 'customize' } )
		) {
			onEditChange?.( true );
		}

		// Only react to the layout count flipping to zero; firing on every
		// onEditChange identity change would also reopen edit mode after the
		// user explicitly closed it on a non-empty layout.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ stagingLayout.length === 0 ] );

	const value = useMemo< InternalDashboardContextValue >(
		() => ( {
			widgetTypes,
			isResolvingWidgetTypes,
			layout: stagingLayout,
			onLayoutChange: stageLayout,
			onLayoutReset,
			gridSettings,
			commit,
			cancel,
			scheduleAutoSave,
			flushAutoSave,
			hasUncommittedChanges,
			editMode,
			onEditChange,
			resolveWidgetModule,
			canPerform,
			runtimeActions,
			pendingActions,
		} ),
		[
			widgetTypes,
			isResolvingWidgetTypes,
			stagingLayout,
			stageLayout,
			onLayoutReset,
			gridSettings,
			commit,
			cancel,
			scheduleAutoSave,
			flushAutoSave,
			hasUncommittedChanges,
			editMode,
			onEditChange,
			resolveWidgetModule,
			canPerform,
			runtimeActions,
			pendingActions,
		]
	);

	return <Context.Provider value={ value }>{ children }</Context.Provider>;
}
