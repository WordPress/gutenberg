import * as interfaceApis from '@wordpress/interface';
import { lock } from './lock-unlock';
import BackButton from './components/header/back-button';
import Editor from './components/editor';
import PluginPostExcerpt from './components/post-excerpt/plugin';
import PostCardPanel from './components/post-card-panel';
import PreferencesModal from './components/preferences-modal';
import { usePostActions } from './components/post-actions/actions';
import usePostFields from './components/post-fields';
import MoreMenuItem from './components/more-menu/more-menu-item';
import MoreMenuPreferenceItem from './components/more-menu/more-menu-preference-item';
import ToolsMoreMenuGroup from './components/more-menu/tools-more-menu-group';
import SiteExport from './components/site-export';
import ViewMoreMenuGroup from './components/more-menu/view-more-menu-group';
import ResizableEditor from './components/resizable-editor';
import GlobalStylesUIWrapper from './components/global-styles';
import { StyleBookPreview } from './components/style-book';
import { useGlobalStyles, useStyle } from './components/global-styles/hooks';
import { GlobalStylesActionMenu } from './components/global-styles/menu';
import { useGlobalStylesPanel } from './components/global-styles-sidebar/panel';
import WelcomeGuideStyles from './components/global-styles-sidebar/welcome-guide';
import { SitePanelHeader } from './components/site-panel';
import PostActions from './components/post-actions';
import UploadProgressSnackbar from './components/upload-progress-snackbar';

const { store: interfaceStore, ...remainingInterfaceApis } = interfaceApis;

export const privateApis = {};
lock( privateApis, {
	BackButton,
	Editor,
	PluginPostExcerpt,
	PostCardPanel,
	PostActions,
	PreferencesModal,
	SitePanelHeader,
	usePostActions,
	usePostFields,
	MoreMenuItem,
	MoreMenuPreferenceItem,
	ToolsMoreMenuGroup,
	SiteExport,
	ViewMoreMenuGroup,
	ResizableEditor,
	UploadProgressSnackbar,
	// Global Styles
	GlobalStylesUIWrapper,
	GlobalStylesActionMenu,
	useGlobalStylesPanel,
	WelcomeGuideStyles,
	StyleBookPreview,
	useGlobalStyles,
	useStyle,
	// This is a temporary private API while we're updating the site editor to use EditorProvider.
	interfaceStore,
	...remainingInterfaceApis,
} );
