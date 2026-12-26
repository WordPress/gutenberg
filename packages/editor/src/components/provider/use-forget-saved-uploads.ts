import { useRegistry } from '@wordpress/data';
import { useEffect } from '@wordpress/element';
import { store as uploadStore } from '@wordpress/upload-media';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

/**
 * Forgets the finished uploads once the post is saved with their attachments.
 */
export default function useForgetSavedUploads() {
	const registry = useRegistry();

	useEffect( () => {
		const { isSavingPost, isAutosavingPost, didPostSaveRequestSucceed } =
			registry.select( editorStore );
		let savedAt: number | undefined;

		// An effect of `isSavingPost` would run too late to tell which uploads
		// finished before the content was read.
		return registry.subscribe( () => {
			if ( isSavingPost() ) {
				// The autosave of a published post does not update the post.
				if ( ! isAutosavingPost() ) {
					savedAt ??= Date.now();
				}
			} else if ( savedAt !== undefined ) {
				if ( didPostSaveRequestSucceed() ) {
					unlock(
						registry.dispatch( uploadStore )
					).forgetFinishedUploads( savedAt );
				}
				savedAt = undefined;
			}
		}, editorStore );
	}, [ registry ] );
}
