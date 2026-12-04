import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import type { ReactNode } from 'react';
import { store as editorStore } from '../../store';

function checkSupport(
	supports: Record< string, unknown > = {},
	key: string
): boolean {
	// Check for top-level support keys.
	if ( supports[ key ] !== undefined ) {
		return !! supports[ key ];
	}

	const [ topKey, subKey ] = key.split( '.' );
	// Try to unwrap sub-properties from the superfluous array.
	const [ subProperties ] = Array.isArray( supports[ topKey ] )
		? ( supports[ topKey ] as unknown[] )
		: [];

	return Array.isArray( subProperties )
		? subProperties.includes( subKey )
		: !! ( subProperties as Record< string, unknown > | undefined )?.[
				subKey
			];
}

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
