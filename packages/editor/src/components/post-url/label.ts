import { useSelect } from '@wordpress/data';
import { filterURLForDisplay, safeDecodeURIComponent } from '@wordpress/url';
import { store as editorStore } from '../../store';

/**
 * Represents a label component for a post URL.
 *
 * @return The PostURLLabel component.
 */
export default function PostURLLabel() {
	return usePostURLLabel();
}

/**
 * Custom hook to get the label for the post URL.
 *
 * @return The filtered and decoded post URL label.
 */
export function usePostURLLabel() {
	const postLink = useSelect(
		( select ) => select( editorStore ).getPermalink(),
		[]
	);
	return filterURLForDisplay(
		// @ts-expect-error Bug: `getPermalink()` can return `null`, which decodes to "null".
		safeDecodeURIComponent( postLink )
	);
}
