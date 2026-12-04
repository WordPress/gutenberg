import { useSelect } from '@wordpress/data';
import type { ReactNode } from 'react';
import { store as editorStore } from '../../store';

/**
 * Wrapper component that renders its children only if post has a publish action.
 *
 * @param props          Props.
 * @param props.children Children to be rendered.
 *
 * @return The component to be rendered or null if there is no publish action.
 */
export default function PostScheduleCheck( {
	children,
}: {
	children: ReactNode;
} ) {
	const hasPublishAction = useSelect( ( select ) => {
		return (
			(
				select( editorStore ).getCurrentPost() as {
					_links?: Record< string, unknown >;
				}
			 )._links?.[ 'wp:action-publish' ] ?? false
		);
	}, [] );

	if ( ! hasPublishAction ) {
		return null;
	}

	return children;
}
