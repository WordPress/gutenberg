import type { ComponentType, ReactNode } from 'react';
import { privateApis as editorPrivateApis } from '@wordpress/editor';
import { store as coreDataStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { Spinner as WCSpinner } from '@wordpress/components';
import { useMemo } from '@wordpress/element';
import { useStylesId } from '../../hooks/use-styles-id';
import { useEditorSettings } from '../../hooks/use-editor-settings';
import { useEditorAssets } from '../../hooks/use-editor-assets';
import { unlock } from '../../lock-unlock';

const {
	Editor: PrivateEditor,
	BackButton,
	PreferencesModal,
	ToolsMoreMenuGroup,
	SiteExport,
	UploadProgressSnackbar,
} = unlock( editorPrivateApis );

/**
 * A view the host adds to the editor's rail, opened in the panel beside it.
 */
export interface RailView {
	id: string;
	label: string;
	icon: React.JSX.Element;
	component: ComponentType;
}

/**
 * The views of the host's rail, and which of them is open. The host draws
 * the rail; the editor draws the open view's panel, and only previews the
 * document while one is open.
 */
export interface Rail {
	views: RailView[];
	openViewId: string | null;
	onChangeView: ( id: string | null ) => void;
	/**
	 * Closes the open view from its panel, for a host that hands focus back
	 * to its rail.
	 */
	onCloseView?: () => void;
	/**
	 * Where the host wants the open view's panel drawn. Without one, the
	 * panel shows in the editor's secondary sidebar.
	 */
	panelContainer?: HTMLElement | null;
	/**
	 * The documents edited most recently, the latest first. They are listed
	 * before the rest when all of the site's documents are previewed.
	 */
	recentDocuments?: { postType: string; id: string | number }[];
	/**
	 * Opens a document in the editor. With it, the editor can preview all of
	 * the site's documents while Styles is open, and open the one chosen.
	 */
	onOpenDocument?: ( document: {
		postType: string;
		id: string | number;
	} ) => void;
	/**
	 * Opens the site's homepage in the editor. With it and `onOpenDocument`,
	 * the links of a previewed page or post can be followed, the ones to
	 * the homepage included.
	 */
	onOpenHomepage?: () => void;
	/**
	 * Whether the document is open as the site's homepage, and not chosen
	 * for itself. Its links can then be followed even where a template
	 * draws it.
	 */
	isHomepage?: boolean;
}

interface EditorProps {
	postType?: string;
	postId?: string;
	settings?: Record< string, any >;
	backButton?: ReactNode;
	onActionPerformed?: ( actionId: string, items: any[] ) => void;
	initialViewport?: string;
	renderingMode?: string;
	rail?: Rail;
}

/**
 * Lazy-loading editor component that handles asset loading and settings initialization.
 *
 * @param {Object}    props                   Component props
 * @param {string}    props.postType          Optional post type to edit. If not provided, resolves to homepage.
 * @param {string}    props.postId            Optional post ID to edit. If not provided, resolves to homepage.
 * @param {Object}    props.settings          Optional extra settings to merge with editor settings
 * @param {ReactNode} props.backButton        Optional back button to render in editor header
 * @param {Function}  props.onActionPerformed Optional callback run after a post action
 * @param {string}    props.initialViewport   Optional device type the entity opens at
 * @param {string}    props.renderingMode     Optional rendering mode the editor stays in, for a route that shows the site rather than one piece of content
 * @param {Object}    props.rail              Optional views of the host's rail, each opened in a panel where the inserter and List View open
 * @return The editor component with loading states
 */
export function Editor( {
	postType,
	postId,
	settings,
	backButton,
	onActionPerformed,
	initialViewport,
	renderingMode,
	rail,
}: EditorProps ) {
	// Resolve homepage when no postType/postId provided
	const homePage = useSelect(
		( select ) => {
			// Only resolve homepage when both postType and postId are missing
			if ( postType || postId ) {
				return null;
			}
			const { getHomePage } = unlock( select( coreDataStore ) );
			return getHomePage();
		},
		[ postType, postId ]
	);

	// Use provided postType/postId, or fall back to homepage resolution
	const resolvedPostType = postType || homePage?.postType;
	const resolvedPostId = postId || homePage?.postId;

	// Resolve template ID from post type/ID
	const templateId = useSelect(
		( select ) => {
			if ( ! resolvedPostType || ! resolvedPostId ) {
				return undefined;
			}
			if ( resolvedPostType === 'wp_template' ) {
				return resolvedPostId;
			}
			// Use private API to get template ID for this post
			return unlock( select( coreDataStore ) ).getTemplateId(
				resolvedPostType,
				resolvedPostId
			);
		},
		[ resolvedPostType, resolvedPostId ]
	);

	// Resolve styles ID from template
	const stylesId = useStylesId( { templateId } );

	// Load editor settings and assets
	const { isReady: settingsReady, editorSettings } = useEditorSettings( {
		stylesId,
	} );
	const { isReady: assetsReady } = useEditorAssets();
	const finalSettings = useMemo(
		() => ( {
			...editorSettings,
			...settings,
			/*
			 * The theme's styles and the user's global styles, then whatever the
			 * host adds for the surface it is rendering into. Spelled out after
			 * the spread because `styles` is a list each source adds to: a host
			 * contributing its own must not drop everyone else's.
			 */
			styles: [
				...( editorSettings.styles ?? [] ),
				...( settings?.styles ?? [] ),
			],
		} ),
		[ editorSettings, settings ]
	);

	// Show loading spinner while assets or settings are loading
	if ( ! settingsReady || ! assetsReady ) {
		return (
			<div
				style={ {
					display: 'flex',
					justifyContent: 'center',
					alignItems: 'center',
					height: '100vh',
				} }
			>
				<WCSpinner />
			</div>
		);
	}

	// Render the editor when ready
	return (
		<>
			<PrivateEditor
				postType={ resolvedPostType }
				postId={ resolvedPostId }
				templateId={ templateId }
				settings={ finalSettings }
				styles={ finalSettings.styles }
				onActionPerformed={ onActionPerformed }
				initialViewport={ initialViewport }
				renderingMode={ renderingMode }
				rail={ rail }
			>
				{ backButton && <BackButton>{ backButton }</BackButton> }
				{ /*
				   Opened from the editor's own menu and from the command the editor
				   registers, both of which exist only while it is mounted. Renders
				   nothing until one of them opens it.
				 */ }
				<PreferencesModal />
				{ /*
				   Self-gated: renders only while editing a template or template
				   part, the entities the exported theme is made of.
				 */ }
				<ToolsMoreMenuGroup>
					<SiteExport />
				</ToolsMoreMenuGroup>
			</PrivateEditor>
			{ /*
			   Renders nothing: it manages a notice that the host's snackbar
			   list displays. Mounted here rather than in boot so that pages
			   without an editor don't load it. A sibling of the editor so it
			   stays mounted while switching between entities.
			 */ }
			<UploadProgressSnackbar />
		</>
	);
}
