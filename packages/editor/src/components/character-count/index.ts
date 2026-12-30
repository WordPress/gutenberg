import { useSelect } from '@wordpress/data';
import { count as characterCount } from '@wordpress/wordcount';
import { store as editorStore } from '../../store';

/**
 * Renders the character count of the post content.
 *
 * @return The character count.
 */
export default function CharacterCount(): number {
	const content = useSelect(
		( select ) =>
			select( editorStore ).getEditedPostAttribute( 'content' ) as string,
		[]
	);

	return characterCount( content, 'characters_including_spaces' );
}
