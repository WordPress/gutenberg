import { store as blockEditorStore } from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import { useMediaQuery, useViewportMatch } from '@wordpress/compose';
import { store as preferencesStore } from '@wordpress/preferences';
import type { ReactNode } from 'react';
import { useState } from '@wordpress/element';
import { PinnedItems } from '@wordpress/interface';
import CollapsibleBlockToolbar from '../collapsible-block-toolbar';
import type { PostPublishButtonProps } from '../post-publish-button/types';
import DocumentBar from '../document-bar';
import DocumentTools from '../document-tools';
import HeaderSkeleton from './header-skeleton';
import PreviousDocumentButton from './previous-document-button';
import MoreMenu from '../more-menu';
import PostPreviewButton from '../post-preview-button';
import PostPublishButtonOrToggle from '../post-publish-button/post-publish-button-or-toggle';
import PostSavedState from '../post-saved-state';
import PostViewLink from '../post-view-link';
import PreviewDropdown from '../preview-dropdown';
import SettingsToggle from './settings-toggle';
import ZoomOutToggle from '../zoom-out-toggle';
import { store as editorStore } from '../../store';
import { CollaboratorsPresence } from '../collaborators-presence/index';
import { unlock } from '../../lock-unlock';

function Header( {
	customSaveButton,
	forceIsDirty,
	setEntitiesSavedStatesCallback,
	// Beside a host's rail the header is slim, and only holds what editing
	// takes: the way back to the document this one was reached from, the
	// button for the panel at the start of the canvas, undo and redo,
	// then the document, then saving and the button for the panel at the
	// end. Everything else is reached from those panels, from the host's
	// menu, or with a command.
	isCompact = false,
	onActionPerformed,
}: {
	customSaveButton?: ReactNode;
	forceIsDirty?: boolean;
	setEntitiesSavedStatesCallback?: PostPublishButtonProps[ 'setEntitiesSavedStatesCallback' ];
	isCompact?: boolean;
	onActionPerformed?: ( actionId: string, items: unknown[] ) => void;
} ) {
	const isWideViewport = useViewportMatch( 'large' );
	const isLargeViewport = useViewportMatch( 'medium' );
	const isTooNarrowForDocumentBar = useMediaQuery( '(max-width: 403px)' );
	const {
		postId,
		postType,
		isTextEditor,
		isPublishSidebarOpened,
		showIconLabels,
		hasFixedToolbar,
		hasBlockSelection,
		hasSectionRootClientId,
		isStylesCanvasActive,
	} = useSelect( ( select ) => {
		const { get: getPreference } = select( preferencesStore );
		const {
			getEditorMode,
			getCurrentPostType,
			getCurrentPostId,
			isPublishSidebarOpened: _isPublishSidebarOpened,
		} = select( editorStore );
		const { getStylesPath, getShowStylebook } = unlock(
			select( editorStore )
		);
		const { getBlockSelectionStart, getSectionRootClientId } = unlock(
			select( blockEditorStore )
		);

		return {
			postId: getCurrentPostId(),
			postType: getCurrentPostType(),
			isTextEditor: getEditorMode() === 'text',
			isPublishSidebarOpened: _isPublishSidebarOpened(),
			showIconLabels: getPreference( 'core', 'showIconLabels' ),
			hasFixedToolbar: getPreference( 'core', 'fixedToolbar' ),
			hasBlockSelection: !! getBlockSelectionStart(),
			hasSectionRootClientId: !! getSectionRootClientId(),
			isStylesCanvasActive:
				!! getStylesPath()?.startsWith( '/revisions' ) ||
				getShowStylebook(),
		};
	}, [] );

	const canBeZoomedOut =
		[ 'post', 'page', 'wp_template' ].includes( postType! ) &&
		hasSectionRootClientId;

	const [ isBlockToolsCollapsed, setIsBlockToolsCollapsed ] =
		useState( true );

	const hasCenter =
		! isTooNarrowForDocumentBar &&
		( ! hasFixedToolbar ||
			( hasFixedToolbar &&
				( ! hasBlockSelection || isBlockToolsCollapsed ) ) );

	const saveButton = (
		<>
			{ ! customSaveButton && (
				<PostPublishButtonOrToggle
					forceIsDirty={ forceIsDirty }
					setEntitiesSavedStatesCallback={
						setEntitiesSavedStatesCallback
					}
				/>
			) }
			{ customSaveButton }
		</>
	);

	return (
		<HeaderSkeleton
			className={ isCompact ? 'is-compact' : undefined }
			toolbar={
				<>
					{ isCompact && <PreviousDocumentButton /> }
					<DocumentTools
						disableBlockTools={
							isStylesCanvasActive || isTextEditor
						}
						hasLeftPanel={ isCompact }
					/>
					{ hasFixedToolbar && isLargeViewport && (
						<CollapsibleBlockToolbar
							isCollapsed={ isBlockToolsCollapsed }
							onToggle={ setIsBlockToolsCollapsed }
						/>
					) }
				</>
			}
			center={
				hasCenter ? (
					<>
						<CollaboratorsPresence
							postType={ postType }
							postId={ postId as number | null }
						/>
						<DocumentBar
							onActionPerformed={ onActionPerformed }
							showActions={ ! isCompact }
						/>
					</>
				) : undefined
			}
			settings={
				isCompact ? (
					<>
						{ saveButton }
						<SettingsToggle />
					</>
				) : (
					<>
						{ ! hasCenter && ! isTooNarrowForDocumentBar && (
							<CollaboratorsPresence
								postType={ postType }
								postId={ postId as number | null }
							/>
						) }
						{ ! customSaveButton && ! isPublishSidebarOpened && (
							/*
							 * This button isn't completely hidden by the publish sidebar.
							 * We can't hide the whole toolbar when the publish sidebar is open because
							 * we want to prevent mounting/unmounting the PostPublishButtonOrToggle DOM node.
							 * We track that DOM node to return focus to the PostPublishButtonOrToggle
							 * when the publish sidebar has been closed.
							 */
							<PostSavedState forceIsDirty={ forceIsDirty } />
						) }

						<PostViewLink />

						<PreviewDropdown
							forceIsAutosaveable={ forceIsDirty }
							disabled={ isStylesCanvasActive }
						/>

						<PostPreviewButton
							className="editor-header__post-preview-button"
							forceIsAutosaveable={ forceIsDirty }
						/>

						{ isWideViewport && canBeZoomedOut && (
							<ZoomOutToggle disabled={ isStylesCanvasActive } />
						) }

						{ ( isWideViewport || ! showIconLabels ) && (
							<PinnedItems.Slot scope="core" />
						) }

						{ saveButton }
						<MoreMenu />
					</>
				)
			}
		/>
	);
}

export default Header;
