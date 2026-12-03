import { doAction } from '@wordpress/hooks';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

export function setIsReady( kind: string, name: string ) {
	return {
		type: 'SET_IS_READY' as const,
		kind,
		name,
	};
}

/**
 * Fires the `core.registerPostTypeSchema` hook once for each post type.
 *
 * The fields and the actions of a post type come from the server, so there
 * is nothing left to register here. The hook still fires for the code that
 * listens to it.
 *
 * @param postType The post type.
 */
export const registerPostTypeSchema =
	( postType: string ) =>
	( { registry }: { registry: any } ) => {
		const isReady = unlock( registry.select( editorStore ) ).isEntityReady(
			'postType',
			postType
		);
		if ( isReady ) {
			return;
		}

		unlock( registry.dispatch( editorStore ) ).setIsReady(
			'postType',
			postType
		);

		doAction( 'core.registerPostTypeSchema', postType );
	};
