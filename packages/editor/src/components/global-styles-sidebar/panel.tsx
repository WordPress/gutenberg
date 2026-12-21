import { Button as WCButton } from '@wordpress/components';
import { Stack } from '@wordpress/ui';
import { __ } from '@wordpress/i18n';
import { seen, backup } from '@wordpress/icons';
import { useSelect, useDispatch } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import { store as preferencesStore } from '@wordpress/preferences';
import { useViewportMatch, usePrevious } from '@wordpress/compose';
import { store as coreStore } from '@wordpress/core-data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import GlobalStylesUI from '../global-styles';
import { GlobalStylesActionMenu } from '../global-styles/menu';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

interface GlobalStylesPanelOptions {
	/**
	 * Whether the Styles UI is showing.
	 */
	isActive: boolean;
	/**
	 * Whether closing the style book reopens List View, for editors where
	 * List View sits beside the Styles UI rather than in its place.
	 */
	restoresListView?: boolean;
}

/**
 * The Styles UI, for a sidebar or panel to show: its header's buttons, and
 * its screens. Its navigation starts again each time it shows.
 *
 * @param options                  Options.
 * @param options.isActive         Whether the Styles UI is showing.
 * @param options.restoresListView Whether closing the style book reopens
 *                                 List View.
 * @return The header's buttons and the screens.
 */
export function useGlobalStylesPanel( {
	isActive,
	restoresListView = false,
}: GlobalStylesPanelOptions ) {
	const {
		shouldResetNavigation,
		stylesPath,
		showStylebook,
		showListViewByDefault,
		hasRevisions,
		editorSettings,
		styleStateViewport,
	} = useSelect(
		( select ) => {
			const { get } = select( preferencesStore );
			const {
				getStylesPath,
				getShowStylebook,
				getEditorMode,
				getEditorSettings,
			} = unlock( select( editorStore ) );
			const _isVisualEditorMode = 'visual' === getEditorMode();
			const { getEntityRecord, __experimentalGetCurrentGlobalStylesId } =
				select( coreStore );

			const globalStylesId = __experimentalGetCurrentGlobalStylesId();
			const globalStyles = globalStylesId
				? getEntityRecord( 'root', 'globalStyles', globalStylesId )
				: undefined;

			return {
				stylesPath: getStylesPath(),
				showStylebook: getShowStylebook(),
				// Never in preview mode, where whatever renders the preview
				// owns the styles path: the site editor's Styles panel sets
				// it to show a revision.
				shouldResetNavigation:
					! getEditorSettings().isPreviewMode &&
					( ! isActive || ! _isVisualEditorMode ),
				showListViewByDefault: get( 'core', 'showListViewByDefault' ),
				hasRevisions:
					!! globalStyles?._links?.[ 'version-history' ]?.[ 0 ]
						?.count,
				editorSettings: getEditorSettings(),
				styleStateViewport: unlock(
					select( blockEditorStore )
				).getStyleStateViewport(),
			};
		},
		[ isActive ]
	);
	const { setStylesPath, setShowStylebook, resetStylesNavigation } = unlock(
		useDispatch( editorStore )
	);
	const { setIsListViewOpened } = useDispatch( editorStore );
	const isMobileViewport = useViewportMatch( 'medium', '<' );

	const isRevisionsOpened =
		stylesPath.startsWith( '/revisions' ) && ! showStylebook;
	const isRevisionsStyleBookOpened =
		stylesPath.startsWith( '/revisions' ) && showStylebook;

	const wasActive = usePrevious( isActive );

	// Reset navigation when the UI shows, unless whatever showed it selected
	// a path first — "Revisions" in the site editor sidebar sets /revisions
	// and shows the UI together, and that path must survive. Only in the
	// visual editor: the code editor has no styles canvas to show, and
	// `shouldResetNavigation` clears the path there anyway.
	const hasRequestedPath = stylesPath !== '/' && ! shouldResetNavigation;
	useEffect( () => {
		if ( isActive && ! wasActive && ! hasRequestedPath ) {
			resetStylesNavigation();
		}
	}, [ isActive, wasActive, hasRequestedPath, resetStylesNavigation ] );

	useEffect( () => {
		if ( shouldResetNavigation ) {
			resetStylesNavigation();
		}
	}, [ shouldResetNavigation, resetStylesNavigation ] );

	const toggleRevisions = () => {
		if ( restoresListView ) {
			setIsListViewOpened( false );
		}
		setStylesPath(
			isRevisionsOpened || isRevisionsStyleBookOpened ? '/' : '/revisions'
		);
	};
	const toggleStyleBook = () => {
		if ( restoresListView ) {
			setIsListViewOpened( showStylebook && showListViewByDefault );
		}
		setShowStylebook( ! showStylebook );
	};

	const actions = (
		<Stack
			className="editor-global-styles-sidebar__header-actions"
			direction="row"
			align="center"
			justify="flex-end"
			gap="xs"
		>
			{ ! isMobileViewport && (
				<WCButton
					icon={ seen }
					label={ __( 'Style Book' ) }
					isPressed={ showStylebook }
					accessibleWhenDisabled
					disabled={ shouldResetNavigation }
					onClick={ toggleStyleBook }
					size="compact"
				/>
			) }
			<WCButton
				label={ __( 'Revisions' ) }
				icon={ backup }
				onClick={ toggleRevisions }
				accessibleWhenDisabled
				disabled={ ! hasRevisions }
				isPressed={ isRevisionsOpened || isRevisionsStyleBookOpened }
				size="compact"
			/>
			<GlobalStylesActionMenu onChangePath={ setStylesPath } />
		</Stack>
	);

	const content = (
		<GlobalStylesUI
			path={ stylesPath }
			onPathChange={ setStylesPath }
			settings={ editorSettings }
			selectedViewport={ styleStateViewport }
			showResponsiveStateControls={ false }
		/>
	);

	return { actions, content };
}
