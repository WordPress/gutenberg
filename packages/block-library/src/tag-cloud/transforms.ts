import { createBlock } from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import type { TagCloudAttributes } from './types';

const transforms: BlockConfiguration< TagCloudAttributes >[ 'transforms' ] = {
	from: [
		{
			type: 'block',
			blocks: [ 'core/categories' ],
			transform: ( attributes ) => {
				const { taxonomy, showPostCounts, tagName } = attributes as {
					taxonomy?: string;
					showPostCounts?: boolean;
					tagName?: string;
				};
				return createBlock( 'core/tag-cloud', {
					taxonomy,
					showTagCounts: showPostCounts,
					tagName,
				} );
			},
		},
	],
	to: [
		{
			type: 'block',
			blocks: [ 'core/categories' ],
			transform: ( attributes ) => {
				const { taxonomy, showTagCounts, tagName } =
					attributes as TagCloudAttributes;
				return createBlock( 'core/categories', {
					taxonomy,
					showPostCounts: showTagCounts,
					tagName,
				} );
			},
		},
	],
};

export default transforms;
