import { __ } from '@wordpress/i18n';
import { privateApis as editorPrivateApis } from '@wordpress/editor';
import SidebarNavigationScreen from '../sidebar-navigation-screen';
import SidebarNavigationScreenUnsupported from '../sidebar-navigation-screen-unsupported';
import { unlock } from '../../lock-unlock';
import { isClassicThemeWithStyleBookSupport, isThemeDataLoaded } from './utils';
import type { RouteAreaProps } from './types';

const { StyleBookPreview } = unlock( editorPrivateApis );

export const stylebookRoute = {
	name: 'stylebook',
	path: '/stylebook',
	areas: {
		sidebar( { siteData }: RouteAreaProps ) {
			if ( ! isThemeDataLoaded( siteData ) ) {
				return null;
			}
			return isClassicThemeWithStyleBookSupport( siteData ) ? (
				<SidebarNavigationScreen
					title={ __( 'Styles' ) }
					backPath="/"
					description={ __(
						`Preview your website's visual identity: colors, typography, and blocks.`
					) }
				/>
			) : (
				<SidebarNavigationScreenUnsupported />
			);
		},
		preview( { siteData }: RouteAreaProps ) {
			return isClassicThemeWithStyleBookSupport( siteData ) ? (
				<StyleBookPreview
					isStatic
					settings={ siteData.editorSettings }
				/>
			) : undefined;
		},
		mobileContent( { siteData }: RouteAreaProps ) {
			return isClassicThemeWithStyleBookSupport( siteData ) ? (
				<StyleBookPreview
					isStatic
					settings={ siteData.editorSettings }
				/>
			) : undefined;
		},
	},
};
