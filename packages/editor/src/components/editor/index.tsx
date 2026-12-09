import type { ReactNode } from 'react';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Existing usage; avoid UI migration during TypeScript conversion.
	Notice as WCNotice,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { store as editorStore } from '../../store';
import { TEMPLATE_POST_TYPE } from '../../store/constants';
import EditorInterface, {
	type EditorInterfaceProps,
} from '../editor-interface';
import {
	ExperimentalEditorProvider,
	type ExperimentalEditorProviderProps,
} from '../provider';
import Sidebar from '../sidebar';
import NotesSidebar from '../collab-sidebar';
import StyleBookNotes from '../style-book/notes';
import { StyleBookNotesProvider } from '../style-book/notes/context';
import GlobalStylesSidebar from '../global-styles-sidebar';
import { GlobalStylesRenderer } from '../global-styles-renderer';

interface EditorProps extends EditorInterfaceProps {
	postType: string;
	postId: number | string;
	templateId?: number | string;
	settings: ExperimentalEditorProviderProps[ 'settings' ];
	children?: ReactNode;
	initialEdits?: ExperimentalEditorProviderProps[ 'initialEdits' ];
	initialViewport?: string;
	renderingMode?: string;
	onActionPerformed?: ( actionId: string, items: unknown[] ) => void;
	extraContent?: ReactNode;
	extraSidebarPanels?: ReactNode;
}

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
	...props
}: EditorProps ) {
	const {
		post,
		template,
		hasLoadedPost,
		error,
		isBlockTheme,
		showGlobalStyles,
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

			const postArgs: [ string, string, string | number ] = [
				'postType',
				postType,
				postId,
			];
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
				post: getEntityRecord( ...postArgs ) as
					ExperimentalEditorProviderProps[ 'post' ] | undefined,
				template: templateId
					? ( getEntityRecord(
							'postType',
							TEMPLATE_POST_TYPE,
							templateId
						) as
							| ExperimentalEditorProviderProps[ '__unstableTemplate' ]
							| undefined )
					: undefined,
				hasLoadedPost: hasFinishedResolution(
					'getEntityRecord',
					postArgs
				),
				error: (
					getResolutionError( 'getEntityRecord', postArgs ) as
						{ message?: string } | undefined
				 )?.message,
				isBlockTheme: _isBlockTheme,
				showGlobalStyles:
					_isBlockTheme &&
					userCanEditGlobalStyles &&
					( currentPostType === 'wp_template' ||
						currentRenderingMode === 'template-locked' ),
			};
		},
		[ postType, postId, templateId ]
	);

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
					{ /*
					 * The Style Book canvas lives inside the editor interface
					 * and its notes sidebar in a complementary-area fill, so
					 * the provider has to sit above both for them to share the
					 * anchor being added or looked at.
					 */ }
					<StyleBookNotesProvider>
						<EditorInterface { ...props }>
							{ extraContent }
						</EditorInterface>
						{ children }
						<Sidebar
							onActionPerformed={ onActionPerformed }
							extraPanels={ extraSidebarPanels }
						/>
						<NotesSidebar />
						<StyleBookNotes />
					</StyleBookNotesProvider>
					{ isBlockTheme && <GlobalStylesRenderer /> }
					{ showGlobalStyles && <GlobalStylesSidebar /> }
				</ExperimentalEditorProvider>
			) }
		</>
	);
}

export default Editor;
