import { useEffect } from '@wordpress/element';
import { useDispatch } from '@wordpress/data';
import { doAction } from '@wordpress/hooks';
import { store as noticesStore } from '@wordpress/notices';
import { useEntityFields } from './use-entity-fields';
import type { EntityField } from '../private-selectors';

/*
 * The post types `core.registerPostTypeSchema` was fired for, so it fires once
 * for each.
 */
const postTypesWithSchema = new Set< string >();

/**
 * Returns the fields of a post type, and shows a notice when they could not
 * be loaded.
 *
 * @param props          The post type.
 * @param props.postType The post type.
 * @return The fields, empty until they load.
 */
export function usePostFields( {
	postType,
}: {
	postType: string;
} ): EntityField[] {
	// The fields come from the server. The hook only fires for the code that
	// listens to it.
	useEffect( () => {
		if ( ! postTypesWithSchema.has( postType ) ) {
			postTypesWithSchema.add( postType );
			doAction( 'core.registerPostTypeSchema', postType );
		}
	}, [ postType ] );

	const { fields, error } = useEntityFields( {
		kind: 'postType',
		name: postType,
	} );

	// The callers only get the fields, so a failed request would leave their
	// screen without fields and without a word. The notice id is per post
	// type, so the screens that share the fields show it once.
	const { createErrorNotice } = useDispatch( noticesStore );
	useEffect( () => {
		if ( error ) {
			createErrorNotice( error.message, {
				type: 'snackbar',
				id: `editor-post-fields-${ postType }`,
			} );
		}
	}, [ createErrorNotice, error, postType ] );

	return fields;
}
