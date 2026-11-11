import { __experimentalItemGroup as WCItemGroup } from '@wordpress/components';
import { privateApis as routerPrivateApis } from '@wordpress/router';
import {
	trash,
	pages,
	drafts,
	published,
	scheduled,
	pending,
	notAllowed,
} from '@wordpress/icons';
import { useViewConfig } from '@wordpress/views';
import { addQueryArgs } from '@wordpress/url';
import { unlock } from '../../lock-unlock';
import SidebarNavigationItem from '../sidebar-navigation-item';
import type { DataViewsSidebarContentProps, ViewListItem } from './types';

const { useLocation } = unlock( routerPrivateApis );

const VIEW_CONFIG_FIELDS = [ 'view_list' ];

const SLUG_TO_ICON = {
	all: pages,
	published,
	future: scheduled,
	drafts,
	pending,
	private: notAllowed,
	trash,
};
const defaultResolveIcon = ( view: ViewListItem ) => {
	return SLUG_TO_ICON[ view.slug as keyof typeof SLUG_TO_ICON ];
};

export default function DataViewsSidebarContent( {
	postType,
	resolveIcon = defaultResolveIcon,
}: DataViewsSidebarContentProps ) {
	const {
		path,
		query: { activeView = 'all' },
	} = useLocation();
	const { view_list: viewList } = useViewConfig( {
		kind: 'postType',
		name: postType,
		fields: VIEW_CONFIG_FIELDS,
	} );
	if ( ! postType ) {
		return null;
	}

	return (
		<>
			<WCItemGroup className="edit-site-sidebar-dataviews">
				{ viewList?.map( ( view ) => {
					const isActive = view.slug === activeView;
					const slug = view.slug === 'all' ? undefined : view.slug;
					const icon = resolveIcon( view );
					return (
						<SidebarNavigationItem
							key={ view.slug }
							icon={ icon }
							// Views narrowed by more than their status have no count.
							suffix={
								typeof view.count === 'number' && (
									<span>{ view.count.toLocaleString() }</span>
								)
							}
							to={ addQueryArgs( path, {
								activeView: slug,
							} ) }
							aria-current={ isActive ? 'true' : undefined }
						>
							{ view.title }
						</SidebarNavigationItem>
					);
				} ) }
			</WCItemGroup>
		</>
	);
}
