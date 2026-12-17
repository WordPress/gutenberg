import { useSelect, useDispatch } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { backup, seen } from '@wordpress/icons';
import { store as preferencesStore } from '@wordpress/preferences';
import { useViewportMatch } from '@wordpress/compose';
import { store as coreStore } from '@wordpress/core-data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import {
	// The rail is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
} from '@wordpress/ui';
import GlobalStylesUI from '../global-styles';
import { GlobalStylesActionMenu } from '../global-styles/menu';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

/**
 * The Style Book, Revisions and more actions for Styles, shown in the header
 * of its panel beside the rail.
 */
export function GlobalStylesRailActions() {
	const { stylesPath, showStylebook, showListViewByDefault, hasRevisions } =
		useSelect( ( select ) => {
			const { getStylesPath, getShowStylebook } = unlock(
				select( editorStore )
			);
			const { getEntityRecord, __experimentalGetCurrentGlobalStylesId } =
				select( coreStore );
			const globalStylesId = __experimentalGetCurrentGlobalStylesId();
			const globalStyles = globalStylesId
				? getEntityRecord( 'root', 'globalStyles', globalStylesId )
				: undefined;
			return {
				stylesPath: getStylesPath(),
				showStylebook: getShowStylebook(),
				showListViewByDefault: select( preferencesStore ).get(
					'core',
					'showListViewByDefault'
				),
				hasRevisions:
					!! globalStyles?._links?.[ 'version-history' ]?.[ 0 ]
						?.count,
			};
		}, [] );
	const isVisualMode = useSelect(
		( select ) => select( editorStore ).getEditorMode() === 'visual',
		[]
	);
	const { setStylesPath, setShowStylebook } = unlock(
		useDispatch( editorStore )
	);
	const { setIsListViewOpened } = useDispatch( editorStore );
	const isMobileViewport = useViewportMatch( 'medium', '<' );
	const isRevisionsOpened = stylesPath.startsWith( '/revisions' );

	return (
		<>
			{ ! isMobileViewport && (
				<IconButton
					icon={ seen }
					size="compact"
					variant="minimal"
					tone="neutral"
					label={ __( 'Style Book' ) }
					aria-pressed={ showStylebook }
					disabled={ ! isVisualMode }
					onClick={ () => {
						setIsListViewOpened(
							showStylebook && showListViewByDefault
						);
						setShowStylebook( ! showStylebook );
					} }
				/>
			) }
			<IconButton
				icon={ backup }
				size="compact"
				variant="minimal"
				tone="neutral"
				label={ __( 'Revisions' ) }
				aria-pressed={ isRevisionsOpened }
				disabled={ ! hasRevisions || ! isVisualMode }
				onClick={ () =>
					setStylesPath( isRevisionsOpened ? '/' : '/revisions' )
				}
			/>
			<GlobalStylesActionMenu
				hideWelcomeGuide
				onChangePath={ setStylesPath }
			/>
		</>
	);
}

/**
 * Styles, as a view in the rail of the site's views.
 */
export default function GlobalStylesRailView() {
	const { stylesPath, editorSettings, styleStateViewport, isVisualMode } =
		useSelect( ( select ) => {
			const { getStylesPath, getEditorSettings, getEditorMode } = unlock(
				select( editorStore )
			);
			return {
				stylesPath: getStylesPath(),
				editorSettings: getEditorSettings(),
				styleStateViewport: unlock(
					select( blockEditorStore )
				).getStyleStateViewport(),
				isVisualMode: getEditorMode() === 'visual',
			};
		}, [] );
	const { setStylesPath, resetStylesNavigation } = unlock(
		useDispatch( editorStore )
	);

	// Closing Styles also closes the Style Book and revisions it opened in
	// the canvas, and takes it back to its top level for the next time. A host
	// can set the screen it opens on before that. The code editor has no canvas
	// for them.
	useEffect( () => {
		return () => resetStylesNavigation();
	}, [ resetStylesNavigation ] );
	useEffect( () => {
		if ( ! isVisualMode ) {
			resetStylesNavigation();
		}
	}, [ isVisualMode, resetStylesNavigation ] );

	return (
		// The same classes as the Styles sidebar, whose styles this shares.
		<div className="editor-global-styles-sidebar">
			<div className="editor-global-styles-sidebar__panel">
				<GlobalStylesUI
					path={ stylesPath }
					onPathChange={ setStylesPath }
					settings={ editorSettings }
					selectedViewport={ styleStateViewport }
					showResponsiveStateControls={ false }
				/>
			</div>
		</div>
	);
}
