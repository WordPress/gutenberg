import { useSelect, useDispatch } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import { store as uploadStore } from '@wordpress/upload-media';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

const LOCK_NAME = 'upload-in-progress';

const DRAFT_STATUSES = [ 'auto-draft', 'draft', 'pending' ];

/**
 * Locks saving and autosaving while media uploads would be missing from the
 * saved post. A draft can be saved when every upload can be resumed later.
 */
export default function useUploadSaveLock() {
	const shouldLock = useSelect( ( select ) => {
		if ( ! select( uploadStore ).isUploading() ) {
			return false;
		}
		const status = select( editorStore ).getEditedPostAttribute(
			'status'
		) as string;
		return (
			! DRAFT_STATUSES.includes( status ) ||
			unlock( select( uploadStore ) ).hasUnrecoverableUploads()
		);
	}, [] );

	const {
		lockPostSaving,
		unlockPostSaving,
		lockPostAutosaving,
		unlockPostAutosaving,
	} = useDispatch( editorStore );

	useEffect( () => {
		if ( shouldLock ) {
			lockPostSaving( LOCK_NAME );
			lockPostAutosaving( LOCK_NAME );
		} else {
			unlockPostSaving( LOCK_NAME );
			unlockPostAutosaving( LOCK_NAME );
		}

		return () => {
			unlockPostSaving( LOCK_NAME );
			unlockPostAutosaving( LOCK_NAME );
		};
	}, [
		shouldLock,
		lockPostSaving,
		unlockPostSaving,
		lockPostAutosaving,
		unlockPostAutosaving,
	] );
}
