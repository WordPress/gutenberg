import { store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import {
	commentAuthorAvatar,
	layout,
	plugins as pluginIcon,
	globe,
} from '@wordpress/icons';
import { TEMPLATE_POST_TYPE } from '../../utils/constants';
import DataViewsSidebarContent from '../sidebar-dataviews';
import type { ViewListItem } from '../sidebar-dataviews/types';
import type { TemplateWithSource } from './types';

const SOURCE_TO_ICON = {
	user: commentAuthorAvatar,
	theme: layout,
	plugin: pluginIcon,
	site: globe,
};
export default function DataviewsTemplatesSidebarContent() {
	const authorSourceMap = useSelect( ( select ): Record< string, string > => {
		const templates = select(
			coreStore
		).getEntityRecords< TemplateWithSource >(
			'postType',
			TEMPLATE_POST_TYPE,
			{ per_page: -1 }
		);
		if ( ! templates ) {
			return {};
		}
		const map: Record< string, string > = {};
		for ( const template of templates ) {
			if (
				template.author_text &&
				template.original_source &&
				! map[ template.author_text ]
			) {
				map[ template.author_text ] = template.original_source;
			}
		}
		return map;
	}, [] );

	const resolveIcon = ( view: ViewListItem ) => {
		const source = authorSourceMap[ view.slug ];
		return (
			SOURCE_TO_ICON[ source as keyof typeof SOURCE_TO_ICON ] ?? layout
		);
	};

	return (
		<DataViewsSidebarContent
			postType={ TEMPLATE_POST_TYPE }
			resolveIcon={ resolveIcon }
		/>
	);
}
