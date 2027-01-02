import { _x } from '@wordpress/i18n';
import { count as wordCount } from '@wordpress/wordcount';
import usePostContentForStats from '../../hooks/use-post-content-for-stats';

/**
 * Renders the word count of the post content.
 *
 * @return The rendered WordCount component.
 */
export default function WordCount() {
	const content = usePostContentForStats();

	/*
	 * translators: If your word count is based on single characters (e.g. East Asian characters),
	 * enter 'characters_excluding_spaces' or 'characters_including_spaces'. Otherwise, enter 'words'.
	 * Do not translate into your own language.
	 */
	const wordCountType = _x(
		'words',
		'Word count type. Do not translate!'
	) as Parameters< typeof wordCount >[ 1 ];

	return (
		<span className="word-count">
			{ wordCount( content, wordCountType ) }
		</span>
	);
}
