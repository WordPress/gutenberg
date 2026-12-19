import { useSelect, useDispatch } from '@wordpress/data';
import {
	Button as WCButton,
	__experimentalConfirmDialog as ConfirmDialog,
} from '@wordpress/components';
import { useState } from '@wordpress/element';
import { store as interfaceStore } from '@wordpress/interface';
import { __, _x, isRTL, sprintf } from '@wordpress/i18n';
import { dateI18n, getSettings as getDateSettings } from '@wordpress/date';
import { drawerLeft, drawerRight, seen } from '@wordpress/icons';
import HeaderSkeleton from '../header/header-skeleton';
import MoreMenu from '../more-menu';
import PostPreviewButton from '../post-preview-button';
import RevisionsSlider from './revisions-slider';
import { store as editorStore } from '../../store';
import { UNPUBLISHED_POST_STATUSES } from '../../store/constants';
import { sidebars } from '../sidebar/constants';
import { unlock } from '../../lock-unlock';

/**
 * Post fields that restoring a revision replaces. `blocks` is left out: a
 * change to the blocks also edits `content`, and the `blocks` edit stays after
 * a save.
 */
const RESTORED_FIELDS = [ 'title', 'content', 'excerpt', 'meta' ];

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
		sidebarIsOpened,
		hasUnsavedChangesToLose,
	} = useSelect( ( select ) => {
		const editor = unlock( select( editorStore ) );
		// Restoring a revision saves unsaved changes first only when the post
		// is not public, so for other posts it replaces them for good.
		const isSavedBeforeRestore =
			UNPUBLISHED_POST_STATUSES.includes(
				editor.getCurrentPostAttribute( 'status' ) as string
			) &&
			UNPUBLISHED_POST_STATUSES.includes(
				editor.getEditedPostAttribute( 'status' ) as string
			);
		return {
			currentRevisionId: editor.getCurrentRevisionId(),
			isViewingBrowserBackup: editor.isViewingBrowserBackup(),
			browserBackupDate: editor.getBrowserBackup()?.date,
			sidebarIsOpened:
				!! select( interfaceStore ).getActiveComplementaryArea(
					'core'
				),
			hasUnsavedChangesToLose:
				! isSavedBeforeRestore &&
				editor.isEditedPostDirty() &&
				Object.keys( editor.getPostEdits() ).some( ( key ) =>
					RESTORED_FIELDS.includes( key )
				),
		};
	}, [] );

	const [ isConfirmingRestore, setIsConfirmingRestore ] = useState( false );

	const { setCurrentRevisionId, restoreRevision, restoreBrowserBackup } =
		unlock( useDispatch( editorStore ) );

	const { enableComplementaryArea, disableComplementaryArea } =
		useDispatch( interfaceStore );

	const canRestore = !! currentRevisionId || isViewingBrowserBackup;

	const handleRestore = () => {
		if ( isViewingBrowserBackup ) {
			restoreBrowserBackup();
		} else if ( currentRevisionId ) {
			if ( hasUnsavedChangesToLose ) {
				setIsConfirmingRestore( true );
				return;
			}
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
					<ConfirmDialog
						isOpen={ isConfirmingRestore }
						confirmButtonText={ __( 'Restore' ) }
						onConfirm={ () => {
							setIsConfirmingRestore( false );
							if ( currentRevisionId ) {
								restoreRevision( currentRevisionId );
							}
						} }
						onCancel={ () => setIsConfirmingRestore( false ) }
						size="medium"
					>
						{ __(
							'Are you sure you want to restore this revision? Any unsaved changes will be lost.'
						) }
					</ConfirmDialog>
				</>
			}
		/>
	);
}

export default RevisionsHeader;
