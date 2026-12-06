import { __ } from '@wordpress/i18n';
import { resolveSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { loadView } from '@wordpress/views';
import Editor from '../editor';
import SidebarNavigationScreen from '../sidebar-navigation-screen';
import SidebarNavigationScreenUnsupported from '../sidebar-navigation-screen-unsupported';
import DataViewsSidebarContent from '../sidebar-dataviews';
import type { ViewListItem } from '../sidebar-dataviews/types';
import PostList from '../post-list';
import { unlock } from '../../lock-unlock';
import { isThemeDataLoaded } from './utils';
import type { RouteAreaProps } from './types';

async function isListView( query: RouteAreaProps[ 'query' ] ) {
	const { activeView = 'all' } = query;
	const config = await unlock( resolveSelect( coreStore ) ).getViewConfig(
		'postType',
		'page'
	);
	const defaultView = config?.default_view;
	const defaultLayouts = config?.default_layouts;
	const viewEntry = config?.view_list?.find(
		( v: ViewListItem ) => v.slug === activeView
	);
	const view = await loadView( {
		kind: 'postType',
		name: 'page',
		slug: 'default',
		defaultView,
		defaultLayouts,
		activeViewOverrides: viewEntry?.view ?? {},
	} );
	return view.type === 'list';
}

export const pagesRoute = {
	name: 'pages',
	path: '/page',
	areas: {
		sidebar( { siteData }: RouteAreaProps ) {
			if ( ! isThemeDataLoaded( siteData ) ) {
				return null;
			}
			return siteData.currentTheme.is_block_theme ? (
				<SidebarNavigationScreen
					title={ __( 'Pages' ) }
					description={ __(
						'Manage or edit the pages that make up your site, and their appearance.'
					) }
					backPath="/"
					content={ <DataViewsSidebarContent postType="page" /> }
				/>
			) : (
				<SidebarNavigationScreenUnsupported />
			);
		},
		content( { siteData }: RouteAreaProps ) {
			const isBlockTheme = siteData.currentTheme?.is_block_theme;
			return isBlockTheme ? <PostList postType="page" /> : undefined;
		},
		async preview( { query, siteData }: RouteAreaProps ) {
			const isBlockTheme = siteData.currentTheme?.is_block_theme;
			if ( ! isBlockTheme ) {
				return undefined;
			}
			const isList = await isListView( query );
			return isList ? <Editor /> : undefined;
		},
		mobileSidebar( { siteData }: RouteAreaProps ) {
			if ( ! isThemeDataLoaded( siteData ) ) {
				return <></>;
			}
			return siteData.currentTheme.is_block_theme ? undefined : (
				<SidebarNavigationScreenUnsupported />
			);
		},
		mobileContent( { siteData }: RouteAreaProps ) {
			const isBlockTheme = siteData.currentTheme?.is_block_theme;
			return isBlockTheme ? <PostList postType="page" /> : undefined;
		},
	},
	widths: {
		async content( { query }: RouteAreaProps ) {
			const isList = await isListView( query );
			return isList ? 380 : undefined;
		},
	},
};
