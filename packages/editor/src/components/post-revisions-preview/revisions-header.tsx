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
import { sidebars } from '../sidebar/constants';
import { unlock } from '../../lock-unlock';

/**
 * Whether restoring a revision would actually change the post.
 *
 * `restoreRevision` writes the revision's content, title, excerpt and meta back
 * onto the post, so a revision whose fields already match the saved post has
 * nothing to restore. The newest revision is always in that state, because
 * WordPress stores a copy of the post as a revision every time it is saved.
 *
 * The comparison is against the saved post rather than the last revision ID.
 * An autosave becomes the post's latest revision while it exists, so comparing
 * IDs would refuse to restore an autosave, which is the one revision users most
 * often want back.
 *
 * @param {?Object} revision The revision being previewed.
 * @param {Object}  post     The saved post, with raw attribute values.
 * @return {boolean} Whether restoring the revision would change the post.
 */
export function hasChangesToRestore( revision, post ) {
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

	// Revisions only carry meta registered with `revisions_enabled`, so compare
	// the keys the revision actually has instead of the whole meta object.
	//
	// Protected keys are skipped. They hold internal bookkeeping rather than
	// authored content, and revisions do not store it faithfully: the
	// collaborative editing document (`_crdt_document`) is saved empty on every
	// revision, so comparing it would report a difference against every single
	// revision and never let the button settle.
	if ( revision.meta ) {
		return Object.keys( revision.meta ).some(
			( key ) =>
				! key.startsWith( '_' ) &&
				! fastDeepEqual( revision.meta[ key ], post.meta?.[ key ] )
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
		const { getCurrentPostAttribute } = select( editorStore );
		const revisionId = editor.getCurrentRevisionId();
		const viewingBackup = editor.isViewingBrowserBackup();
		return {
			currentRevisionId: revisionId,
			isViewingBrowserBackup: viewingBackup,
			browserBackupDate: editor.getBrowserBackup()?.date,
			canRestore:
				viewingBackup ||
				( !! revisionId &&
					hasChangesToRestore( editor.getCurrentRevision(), {
						content: getCurrentPostAttribute( 'content' ),
						title: getCurrentPostAttribute( 'title' ),
						excerpt: getCurrentPostAttribute( 'excerpt' ),
						meta: getCurrentPostAttribute( 'meta' ),
					} ) ),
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
