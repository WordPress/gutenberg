import { useSelect } from '@wordpress/data';
import { store as editorStore } from '../../store';
import type { PostVisibilityCheckProps } from './types';

/**
 * Determines if the current post can be edited (published)
 * and passes this information to the provided render function.
 *
 * @param props        The component props.
 * @param props.render Function to render the component.
 *                     Receives an object with a `canEdit` property.
 * @return The rendered component.
 */
export default function PostVisibilityCheck( {
	render,
}: PostVisibilityCheckProps ) {
	const canEdit = useSelect( ( select ) => {
		return (
			select( editorStore ).getCurrentPost()._links?.[
				'wp:action-publish'
			] ?? false
		);
	} );

	return render( { canEdit } );
}
