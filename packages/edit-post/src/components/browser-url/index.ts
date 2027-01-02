import { useEffect, useRef, useState } from '@wordpress/element';
import { useSelect, useDispatch } from '@wordpress/data';
import { addQueryArgs, getQueryArg } from '@wordpress/url';
import { store as editorStore } from '@wordpress/editor';
import { unlock } from '../../lock-unlock';
import useClassicRevisionRedirect from './use-classic-revision-redirect';

/**
 * Safari throws when rapid revision changes trigger more than 100 History API
 * calls in 30 seconds.
 */
const URL_WRITE_DEBOUNCE_MS = 300;

/**
 * Returns the Post's Edit URL.
 *
 * @param postId     Post ID.
 * @param revisionId Revision being previewed, if any.
 *
 * @return Post edit URL.
 */
export function getPostEditURL( postId: number, revisionId?: number | null ) {
	const args: Record< string, string | number > = {
		post: postId,
		action: 'edit',
	};
	if ( revisionId ) {
		args.revision = revisionId;
	}
	return addQueryArgs( 'post.php', args );
}

export default function BrowserURL() {
	useClassicRevisionRedirect();

	// Read the initial revision once, before URL sync can overwrite it.
	const [ initialRevisionId ] = useState( () => {
		// Restoring a revision on the classic screen redirects back here
		// with `message=5&revision=<ID>`. That revision ID identifies what
		// was restored; it is not a request to preview it. Opening it would
		// show the revisions timeline instead of the restored post, and
		// when visual revisions are disabled (meta boxes), the classic
		// revision redirect would bounce the user back to `revision.php`.
		if ( getQueryArg( window.location.href, 'message' ) === '5' ) {
			return null;
		}
		const revision = Number(
			getQueryArg( window.location.href, 'revision' )
		);
		return Number.isInteger( revision ) && revision > 0 ? revision : null;
	} );
	const hasHandledInitialRevisionRef = useRef( false );

	const { postId, postStatus, currentRevisionId, isTemplate } = useSelect(
		( select ) => {
			const { getCurrentPost } = select( editorStore );
			const { getCurrentRevisionId } = unlock( select( editorStore ) );
			const post = getCurrentPost();
			const { id, status, type } = post;
			const _isTemplate = [ 'wp_template', 'wp_template_part' ].includes(
				type!
			);

			return {
				postId: id as number | undefined,
				postStatus: status,
				isTemplate: _isTemplate,
				// `post.php` rejects templates because `show_ui` is false. Adding
				// their revision ID to this URL would create a dead link.
				currentRevisionId: _isTemplate ? null : getCurrentRevisionId(),
			};
		},
		[]
	);
	const { openRevision } = unlock( useDispatch( editorStore ) );

	const lastURLWriteTimeRef = useRef< number | null >( null );
	const lastPostIdRef = useRef< number | null >( null );

	useEffect( () => {
		if ( ! postId || isTemplate ) {
			return;
		}
		if ( initialRevisionId && ! hasHandledInitialRevisionRef.current ) {
			hasHandledInitialRevisionRef.current = true;
			openRevision( initialRevisionId );
			return;
		}
		if ( postStatus === 'auto-draft' ) {
			return;
		}
		const previousPostId = lastPostIdRef.current;
		lastPostIdRef.current = postId;
		const url = getPostEditURL( postId, currentRevisionId );
		const write = () => {
			lastURLWriteTimeRef.current = Date.now();
			try {
				window.history.replaceState(
					{ id: postId },
					'Post ' + postId,
					url
				);
			} catch {
				// Leave the URL unchanged. The effect can try again on the next
				// state change.
			}
		};
		if ( previousPostId !== null && previousPostId !== postId ) {
			write();
			return;
		}
		if ( lastURLWriteTimeRef.current === null ) {
			write();
			return;
		}
		if (
			Date.now() - lastURLWriteTimeRef.current >=
			URL_WRITE_DEBOUNCE_MS
		) {
			write();
			return;
		}
		const timeoutId = setTimeout( write, URL_WRITE_DEBOUNCE_MS );
		return () => clearTimeout( timeoutId );
	}, [
		postId,
		postStatus,
		currentRevisionId,
		isTemplate,
		initialRevisionId,
		openRevision,
	] );

	return null;
}
