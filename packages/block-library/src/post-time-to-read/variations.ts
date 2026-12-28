import type { BlockVariation } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import { time, wordCount } from '@wordpress/icons';
import type { PostTimeToReadAttributes } from './types';

const variations: BlockVariation< PostTimeToReadAttributes >[] = [
	{
		name: 'time-to-read',
		title: __( 'Time to Read' ),
		description: __( 'Show minutes required to finish reading the post.' ),
		attributes: {
			displayMode: 'time',
		},
		scope: [ 'inserter', 'transform' ],
		isActive: ( blockAttributes ) =>
			blockAttributes?.displayMode === 'time',
		icon: time,
		isDefault: true,
	},
	{
		name: 'word-count',
		title: __( 'Word Count' ),
		description: __( 'Show the number of words in the post.' ),
		attributes: {
			displayMode: 'words',
		},
		scope: [ 'inserter', 'transform' ],
		isActive: ( blockAttributes ) =>
			blockAttributes?.displayMode === 'words',
		icon: wordCount,
	},
];

export default variations;
