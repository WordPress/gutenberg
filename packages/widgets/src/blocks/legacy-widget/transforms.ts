import { createBlock } from '@wordpress/blocks';
import type { Block, BlockConfiguration } from '@wordpress/blocks';
import type { LegacyWidgetAttributes, RawInstance } from './types';

interface LegacyWidgetTransformItem {
	block: string;
	widget: string;
	transform?: ( raw: RawInstance ) => Record< string, unknown >;
	transformBlock?: ( raw: RawInstance ) => Block;
}

const legacyWidgetTransforms: LegacyWidgetTransformItem[] = [
	{
		block: 'core/calendar',
		widget: 'calendar',
	},
	{
		block: 'core/search',
		widget: 'search',
	},
	{
		block: 'core/html',
		widget: 'custom_html',
		transformBlock: ( { content } ) =>
			createBlock( 'core/html', {}, [], [ content! ] ),
	},
	{
		block: 'core/archives',
		widget: 'archives',
		transform: ( { count, dropdown } ) => {
			return {
				displayAsDropdown: !! dropdown,
				showPostCounts: !! count,
			};
		},
	},
	{
		block: 'core/latest-posts',
		widget: 'recent-posts',
		transform: ( { show_date: displayPostDate, number } ) => {
			return {
				displayPostDate: !! displayPostDate,
				postsToShow: number,
			};
		},
	},
	{
		block: 'core/latest-comments',
		widget: 'recent-comments',
		transform: ( { number } ) => {
			return {
				commentsToShow: number,
			};
		},
	},
	{
		block: 'core/tag-cloud',
		widget: 'tag_cloud',
		transform: ( { taxonomy, count } ) => {
			return {
				showTagCounts: !! count,
				taxonomy,
			};
		},
	},
	{
		block: 'core/categories',
		widget: 'categories',
		transform: ( { count, dropdown, hierarchical } ) => {
			return {
				displayAsDropdown: !! dropdown,
				showPostCounts: !! count,
				showHierarchy: !! hierarchical,
			};
		},
	},
	{
		block: 'core/audio',
		widget: 'media_audio',
		transform: ( { url, preload, loop, attachment_id: id } ) => {
			return {
				src: url,
				id,
				preload,
				loop,
			};
		},
	},
	{
		block: 'core/video',
		widget: 'media_video',
		transform: ( { url, preload, loop, attachment_id: id } ) => {
			return {
				src: url,
				id,
				preload,
				loop,
			};
		},
	},
	{
		block: 'core/image',
		widget: 'media_image',
		transform: ( {
			alt,
			attachment_id: id,
			caption,
			height,
			link_classes: linkClass,
			link_rel: rel,
			link_target_blank: targetBlack,
			link_type: linkDestination,
			link_url: link,
			size: sizeSlug,
			url,
			width,
		} ) => {
			return {
				alt,
				caption,
				height,
				id,
				link,
				linkClass,
				linkDestination,
				linkTarget: targetBlack ? '_blank' : undefined,
				rel,
				sizeSlug,
				url,
				width,
			};
		},
	},
	{
		block: 'core/gallery',
		widget: 'media_gallery',
		transform: ( { ids, link_type: linkTo, size, number } ) => {
			return {
				ids,
				columns: number,
				linkTo,
				sizeSlug: size,
				images: ids!.map( ( id ) => ( {
					id,
				} ) ),
			};
		},
	},
	{
		block: 'core/rss',
		widget: 'rss',
		transform: ( {
			url,
			show_author: displayAuthor,
			show_date: displayDate,
			show_summary: displayExcerpt,
			items,
		} ) => {
			return {
				feedURL: url,
				displayAuthor: !! displayAuthor,
				displayDate: !! displayDate,
				displayExcerpt: !! displayExcerpt,
				itemsToShow: items,
			};
		},
	},
];

const transforms: NonNullable< BlockConfiguration[ 'transforms' ] > = {
	to: legacyWidgetTransforms.map(
		( { block, widget, transform, transformBlock } ) => ( {
			type: 'block',
			blocks: [ block ],
			isMatch: ( attributes: Record< string, unknown > ) => {
				const { idBase, instance } =
					attributes as LegacyWidgetAttributes;
				return idBase === widget && !! instance?.raw;
			},
			transform: ( attributes: Record< string, unknown > ) => {
				// `isMatch` only lets instances with a `raw` value through.
				const { instance } = attributes as LegacyWidgetAttributes & {
					instance: { raw: RawInstance };
				};
				const transformedBlock = transformBlock
					? transformBlock( instance.raw )
					: createBlock(
							block,
							transform ? transform( instance.raw ) : undefined
						);
				if ( ! instance.raw?.title ) {
					return transformedBlock;
				}
				return [
					createBlock( 'core/heading', {
						content: instance.raw.title,
					} ),
					transformedBlock,
				];
			},
		} )
	),
};

export default transforms;
