import { useSelect } from '@wordpress/data';
import type { ReactNode } from 'react';
import PostTypeSupportCheck from '../post-type-support-check';
import { store as editorStore } from '../../store';

/**
 * Component check if there are any post formats.
 *
 * @param props          The component props.
 * @param props.children The child elements to render.
 *
 * @return The rendered component or null if post formats are disabled.
 */
export default function PostFormatCheck( {
	children,
}: {
	children: ReactNode;
} ) {
	const disablePostFormats = useSelect(
		( select ) =>
			select( editorStore ).getEditorSettings().disablePostFormats,
		[]
	);

	if ( disablePostFormats ) {
		return null;
	}

	return (
		<PostTypeSupportCheck supportKeys="post-formats">
			{ children }
		</PostTypeSupportCheck>
	);
}
