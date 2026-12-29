import type { PostEditorAwarenessState as ActiveCollaborator } from '@wordpress/core-data';

/**
 * Whether this session is the one the current user has had the post open in
 * the longest. Every tab of a user picks the same one, so it can do what must
 * happen once per user. The oldest tab is also the likeliest to have seen the
 * content before a change.
 *
 * @param collaborators Sessions that have the post open, this one included.
 * @return True for the oldest session, or when no other one is known.
 */
export function isOldestOwnSession(
	collaborators: Pick<
		ActiveCollaborator,
		'clientId' | 'collaboratorInfo' | 'isConnected' | 'isMe'
	>[]
): boolean {
	const me = collaborators.find( ( { isMe } ) => isMe );
	if ( ! me ) {
		return true;
	}
	return ! collaborators.some(
		( other ) =>
			! other.isMe &&
			other.isConnected &&
			other.collaboratorInfo.id === me.collaboratorInfo.id &&
			( other.collaboratorInfo.enteredAt -
				me.collaboratorInfo.enteredAt ||
				other.clientId - me.clientId ) < 0
	);
}
