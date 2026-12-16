import { useSelect, useDispatch } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { Notice as WCNotice } from '@wordpress/components';
import { useEffect, useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { styles } from '@wordpress/icons';
import { store as interfaceStore } from '@wordpress/interface';
import { store as editorStore } from '../../store';
import { TEMPLATE_POST_TYPE } from '../../store/constants';
import EditorInterface from '../editor-interface';
import { STYLES_RAIL_VIEW_ID } from '../editor-interface/rail';
import { ExperimentalEditorProvider } from '../provider';
import Sidebar from '../sidebar';
import NotesSidebar from '../collab-sidebar';
import GlobalStylesSidebar from '../global-styles-sidebar';
import GlobalStylesRailView, {
	GlobalStylesRailActions,
} from '../global-styles-sidebar/rail-view';
import { sidebars } from '../sidebar/constants';
import { GlobalStylesRenderer } from '../global-styles-renderer';

function Editor( {
	postType,
	postId,
	templateId,
	settings,
	children,
	initialEdits,
	initialViewport,
	renderingMode,

	// This could be part of the settings.
	onActionPerformed,

	// The following abstractions are not ideal but necessary
	// to account for site editor and post editor differences for now.
	extraContent,
	extraSidebarPanels,
	rail,
	...props
} ) {
	const {
		post,
		template,
		hasLoadedPost,
		error,
		isBlockTheme,
		canEditGlobalStyles,
		showGlobalStyles,
		isGlobalStylesSidebarActive,
	} = useSelect(
		( select ) => {
			const {
				getEntityRecord,
				getResolutionError,
				hasFinishedResolution,
				getCurrentTheme,
				__experimentalGetCurrentGlobalStylesId,
				canUser,
			} = select( coreStore );
			const { getRenderingMode, getCurrentPostType } =
				select( editorStore );

			const postArgs = [ 'postType', postType, postId ];
			// Named apart from the `renderingMode` prop, which is what this
			// editor was told to be in rather than what it is in now.
			const currentRenderingMode = getRenderingMode();
			const currentPostType = getCurrentPostType();
			const _isBlockTheme = getCurrentTheme()?.is_block_theme;
			const globalStylesId = __experimentalGetCurrentGlobalStylesId();
			const userCanEditGlobalStyles = globalStylesId
				? canUser( 'update', {
						kind: 'root',
						name: 'globalStyles',
						id: globalStylesId,
					} )
				: false;

			return {
				post: getEntityRecord( ...postArgs ),
				template: templateId
					? getEntityRecord(
							'postType',
							TEMPLATE_POST_TYPE,
							templateId
						)
					: undefined,
				hasLoadedPost: hasFinishedResolution(
					'getEntityRecord',
					postArgs
				),
				error: getResolutionError( 'getEntityRecord', postArgs )
					?.message,
				isBlockTheme: _isBlockTheme,
				canEditGlobalStyles: _isBlockTheme && userCanEditGlobalStyles,
				showGlobalStyles:
					_isBlockTheme &&
					userCanEditGlobalStyles &&
					( currentPostType === 'wp_template' ||
						currentRenderingMode === 'template-locked' ),
				isGlobalStylesSidebarActive:
					select( interfaceStore ).getActiveComplementaryArea(
						'core'
					) === 'edit-site/global-styles',
			};
		},
		[ postType, postId, templateId ]
	);

	/*
	 * With a rail of the site's views, Styles is one of them, whatever is
	 * being edited, rather than a sidebar of its own on the right.
	 */
	const railWithStyles = useMemo( () => {
		if ( ! rail || ! canEditGlobalStyles ) {
			return rail;
		}
		return {
			...rail,
			views: [
				...rail.views,
				{
					id: STYLES_RAIL_VIEW_ID,
					label: __( 'Styles' ),
					icon: styles,
					component: GlobalStylesRailView,
					actions: GlobalStylesRailActions,
				},
			],
		};
	}, [ rail, canEditGlobalStyles ] );

	// The Styles sidebar may still be the open one from before there was a
	// rail; the document's settings take its place.
	const { enableComplementaryArea } = useDispatch( interfaceStore );
	useEffect( () => {
		if ( rail && isGlobalStylesSidebarActive ) {
			enableComplementaryArea( 'core', sidebars.document );
		}
	}, [ rail, isGlobalStylesSidebarActive, enableComplementaryArea ] );

	return (
		<>
			{ hasLoadedPost && ! post && (
				<WCNotice
					status={ !! error ? 'error' : 'warning' }
					isDismissible={ false }
				>
					{ ! error
						? __(
								"You attempted to edit an item that doesn't exist. Perhaps it was deleted?"
							)
						: error }
				</WCNotice>
			) }
			{ !! post && (
				<ExperimentalEditorProvider
					post={ post }
					__unstableTemplate={ template }
					settings={ settings }
					initialEdits={ initialEdits }
					initialViewport={ initialViewport }
					renderingMode={ renderingMode }
					useSubRegistry={ false }
				>
					<EditorInterface
						{ ...props }
						rail={ railWithStyles }
						onActionPerformed={ onActionPerformed }
					>
						{ extraContent }
					</EditorInterface>
					{ children }
					<Sidebar
						onActionPerformed={ onActionPerformed }
						extraPanels={ extraSidebarPanels }
						hasTrackTabs={ !! rail }
					/>
					<NotesSidebar />
					{ isBlockTheme && <GlobalStylesRenderer /> }
					{ showGlobalStyles && ! rail && <GlobalStylesSidebar /> }
				</ExperimentalEditorProvider>
			) }
		</>
	);
}

export default Editor;
