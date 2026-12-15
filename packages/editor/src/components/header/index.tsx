import clsx from 'clsx';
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
import MoreMenu from '../more-menu';
import PostPreviewButton from '../post-preview-button';
import PostPublishButtonOrToggle from '../post-publish-button/post-publish-button-or-toggle';
import PostSavedState from '../post-saved-state';
import PostViewLink from '../post-view-link';
import PreviewDropdown from '../preview-dropdown';
import ZoomOutToggle from '../zoom-out-toggle';
import { store as editorStore } from '../../store';
import { CollaboratorsPresence } from '../collaborators-presence/index';
import { unlock } from '../../lock-unlock';

function Header( {
	customSaveButton,
	forceIsDirty,
	setEntitiesSavedStatesCallback,
	onActionPerformed,
}: {
	customSaveButton?: ReactNode;
	forceIsDirty?: boolean;
	setEntitiesSavedStatesCallback?: PostPublishButtonProps[ 'setEntitiesSavedStatesCallback' ];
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
		isIsolatingSection,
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
		const {
			getBlockSelectionStart,
			getSectionRootClientId,
			getIsolatedSection,
		} = unlock( select( blockEditorStore ) );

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
			isIsolatingSection: !! getIsolatedSection(),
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

	return (
		<HeaderSkeleton
			toolbar={
				<>
					<DocumentTools
						disableBlockTools={
							isStylesCanvasActive || isTextEditor
						}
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
						<DocumentBar onActionPerformed={ onActionPerformed } />
					</>
				) : undefined
			}
			settings={
				<>
					{ ! hasCenter && ! isTooNarrowForDocumentBar && (
						<CollaboratorsPresence
							postType={ postType }
							postId={ postId as number | null }
						/>
					) }
					{ /*
					 * Saving, viewing, previewing and zooming out act on the
					 * page as a whole, so they fade out while a global element
					 * is edited in place, leaving Done, above the element, as
					 * the one thing to press. Changes made there are saved
					 * with the page's, once back on the page. The controls
					 * stay mounted and keep their space, so nothing else in
					 * the header moves.
					 */ }
					<div
						className={ clsx( 'editor-header__document-actions', {
							'is-stepped-aside': isIsolatingSection,
						} ) }
					>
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

						{ /*
						 * Save sits before the sidebar toggles rather than
						 * after them, so the toggles and the options menu keep
						 * their place whatever else in the header comes or
						 * goes.
						 */ }
						{ ! customSaveButton && (
							<PostPublishButtonOrToggle
								forceIsDirty={ forceIsDirty }
								setEntitiesSavedStatesCallback={
									setEntitiesSavedStatesCallback
								}
							/>
						) }
						{ customSaveButton }
					</div>

					{ ( isWideViewport || ! showIconLabels ) && (
						<PinnedItems.Slot scope="core" />
					) }

					<MoreMenu />
				</>
			}
		/>
	);
}

export default Header;
