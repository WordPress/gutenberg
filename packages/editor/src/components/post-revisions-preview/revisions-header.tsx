import fastDeepEqual from 'fast-deep-equal/es6/index.js';
import { useSelect, useDispatch } from '@wordpress/data';
import { Button as WCButton } from '@wordpress/components';
import { store as interfaceStore } from '@wordpress/interface';
import { __, _x, isRTL, sprintf } from '@wordpress/i18n';
import { dateI18n, getSettings as getDateSettings } from '@wordpress/date';
import { drawerLeft, drawerRight, seen } from '@wordpress/icons';
import HeaderSkeleton from '../header/header-skeleton';
import MoreMenu from '../more-menu';
import PostPreviewButton from '../post-preview-button';
import RevisionsSlider from './revisions-slider';
import { store as editorStore } from '../../store';
import type { RestorableFields } from '../../store/types';
import { sidebars } from '../sidebar/constants';
import { unlock } from '../../lock-unlock';

// Matches `POST_META_KEY_FOR_CRDT_DOC_PERSISTENCE` in @wordpress/core-data.
const CRDT_DOCUMENT_META_KEY = '_crdt_document';

interface RestorableRevision {
	content?: { raw?: string };
	title?: { raw?: string };
	excerpt?: { raw?: string };
	meta?: Record< string, unknown >;
}

/**
 * Whether restoring a revision would change the saved post.
 *
 * Compares fields rather than revision IDs, because an autosave is the post's
 * latest revision while it exists.
 *
 * @param revision The revision being previewed.
 * @param post     The saved post, with raw attribute values.
 * @return Whether restoring the revision would change the post.
 */
export function hasChangesToRestore(
	revision: RestorableRevision | null | undefined,
	post: RestorableFields
): boolean {
	if ( ! revision ) {
		return false;
	}

	if ( revision.content?.raw !== post.content ) {
		return true;
	}

	if (
		revision.title?.raw !== undefined &&
		revision.title.raw !== post.title
	) {
		return true;
	}

	if (
		revision.excerpt?.raw !== undefined &&
		revision.excerpt.raw !== post.excerpt
	) {
		return true;
	}

	// Compare the keys the revision carries. The collaborative editing document
	// is not revisioned and comes back empty on every revision, so it is skipped.
	const { meta } = revision;
	if ( meta ) {
		return Object.keys( meta ).some(
			( key ) =>
				key !== CRDT_DOCUMENT_META_KEY &&
				! fastDeepEqual( meta[ key ], post.meta?.[ key ] )
		);
	}

	return false;
}

/**
 * Header component for revisions preview mode.
 *
 * @param props              Component props.
 * @param props.showDiff     Whether diff highlighting is enabled.
 * @param props.onToggleDiff Callback to toggle diff highlighting.
 * @return The revisions header component.
 */
function RevisionsHeader( {
	showDiff,
	onToggleDiff,
}: {
	showDiff: boolean;
	onToggleDiff: () => void;
} ) {
	const {
		currentRevisionId,
		isViewingBrowserBackup,
		browserBackupDate,
		canRestore,
		sidebarIsOpened,
	} = useSelect( ( select ) => {
		const editor = unlock( select( editorStore ) );
		const { getCurrentPostAttribute, isEditedPostDirty } =
			select( editorStore );
		const revisionId = editor.getCurrentRevisionId();
		const viewingBackup = editor.isViewingBrowserBackup();
		return {
			currentRevisionId: revisionId,
			isViewingBrowserBackup: viewingBackup,
			browserBackupDate: editor.getBrowserBackup()?.date,
			canRestore:
				viewingBackup ||
				( !! revisionId &&
					// Restoring replaces unsaved edits too.
					( isEditedPostDirty() ||
						hasChangesToRestore( editor.getCurrentRevision(), {
							content: getCurrentPostAttribute(
								'content'
							) as string,
							title: getCurrentPostAttribute( 'title' ) as string,
							excerpt: getCurrentPostAttribute(
								'excerpt'
							) as string,
							meta: getCurrentPostAttribute( 'meta' ) as
								Record< string, unknown > | undefined,
						} ) ) ),
			sidebarIsOpened:
				!! select( interfaceStore ).getActiveComplementaryArea(
					'core'
				),
		};
	}, [] );

	const { setCurrentRevisionId, restoreRevision, restoreBrowserBackup } =
		unlock( useDispatch( editorStore ) );

	const { enableComplementaryArea, disableComplementaryArea } =
		useDispatch( interfaceStore );

	const handleRestore = () => {
		if ( isViewingBrowserBackup ) {
			restoreBrowserBackup();
		} else if ( currentRevisionId ) {
			restoreRevision( currentRevisionId );
		}
	};

	let browserBackupLabel: string | undefined;
	if ( isViewingBrowserBackup ) {
		browserBackupLabel = browserBackupDate
			? sprintf(
					/* translators: %s: Date and time the backup was made. */
					__( 'Backup in this browser from %s' ),
					dateI18n(
						getDateSettings().formats.datetime,
						browserBackupDate
					)
				)
			: __( 'Backup in this browser' );
	}

	return (
		<HeaderSkeleton
			className="editor-revisions-header"
			toolbar={
				<WCButton
					__next40pxDefaultSize
					size="compact"
					icon={ seen }
					label={ _x( 'Show changes', 'revisions' ) }
					isPressed={ showDiff }
					onClick={ onToggleDiff }
				/>
			}
			center={
				isViewingBrowserBackup ? (
					<span className="editor-revisions-header__no-revisions">
						{ browserBackupLabel }
					</span>
				) : (
					<RevisionsSlider />
				)
			}
			settings={
				<>
					<PostPreviewButton className="editor-header__post-preview-button" />

					<WCButton
						__next40pxDefaultSize
						icon={ isRTL() ? drawerLeft : drawerRight }
						label={ _x( 'Settings', 'panel button label' ) }
						isPressed={ sidebarIsOpened }
						aria-expanded={ sidebarIsOpened }
						onClick={ () => {
							if ( sidebarIsOpened ) {
								disableComplementaryArea( 'core' );
							} else {
								enableComplementaryArea(
									'core',
									sidebars.document
								);
							}
						} }
						size="compact"
					/>

					<WCButton
						__next40pxDefaultSize
						variant="secondary"
						size="compact"
						onClick={ () => setCurrentRevisionId( null ) }
					>
						{ __( 'Exit' ) }
					</WCButton>
					<WCButton
						__next40pxDefaultSize
						accessibleWhenDisabled
						variant="primary"
						size="compact"
						className="editor-revisions-header__restore-button"
						disabled={ ! canRestore }
						onClick={ handleRestore }
					>
						{ __( 'Restore' ) }
					</WCButton>
					<MoreMenu isRevisionMode />
				</>
			}
		/>
	);
}

export default RevisionsHeader;
