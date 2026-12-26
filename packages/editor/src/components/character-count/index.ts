import { count as characterCount } from '@wordpress/wordcount';
import usePostContentForStats from '../../hooks/use-post-content-for-stats';

/**
 * Renders the character count of the post content.
 *
 * @return The character count.
 */
export default function CharacterCount(): number {
	const content = usePostContentForStats();

	return characterCount( content, 'characters_including_spaces' );
}
