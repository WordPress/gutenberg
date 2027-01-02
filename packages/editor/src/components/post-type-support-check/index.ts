import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import type { ReactNode } from 'react';
import { store as editorStore } from '../../store';
import { checkSupport } from './check-support';

export { checkSupport };

/**
 * A component which renders its own children only if the current editor post
 * type supports one of the given `supportKeys` prop.
 *
 * @param props             Props.
 * @param props.children    Children to be rendered if post type supports.
 * @param props.supportKeys String or string array of keys to test.
 *
 * @return The component to be rendered.
 */
function PostTypeSupportCheck( {
	children,
	supportKeys,
}: {
	children?: ReactNode;
	supportKeys: string | string[];
} ) {
	const postType = useSelect( ( select ) => {
		const { getEditedPostAttribute } = select( editorStore );
		const { getPostType } = select( coreStore );
		return getPostType( getEditedPostAttribute( 'type' ) as string ) as
			{ supports?: Record< string, unknown > } | undefined;
	}, [] );
	let isSupported = !! postType;
	if ( postType ) {
		isSupported = (
			Array.isArray( supportKeys ) ? supportKeys : [ supportKeys ]
		).some( ( key ) => checkSupport( postType.supports, key ) );
	}

	if ( ! isSupported ) {
		return null;
	}

	return children;
}

export default PostTypeSupportCheck;
