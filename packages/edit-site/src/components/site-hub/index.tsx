import { useSelect } from '@wordpress/data';
import { Button as WCButton } from '@wordpress/components';
import { __, isRTL } from '@wordpress/i18n';
import {
	store as coreStore,
	privateApis as coreDataPrivateApis,
} from '@wordpress/core-data';
import { memo, forwardRef, useContext } from '@wordpress/element';
import { chevronLeft, chevronRight } from '@wordpress/icons';
import { privateApis as routerPrivateApis } from '@wordpress/router';
import { store as editSiteStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { SidebarNavigationContext } from '../sidebar';
import { ExitSaveModal } from '../save-panel';
const { useLocation, useHistory } = unlock( routerPrivateApis );
const { useExitWithUnsavedChanges } = unlock( coreDataPrivateApis );

export const SiteHubMobile = memo(
	forwardRef( ( props, ref ) => {
		const { path } = useLocation();
		const history = useHistory();
		const { navigate } = useContext( SidebarNavigationContext );
		const { onExitClick, pendingExit } = useExitWithUnsavedChanges();

		const {
			dashboardLink,
			isBlockTheme,
			isClassicThemeWithStyleBookSupport,
		} = useSelect( ( select ) => {
			const { getSettings } = unlock( select( editSiteStore ) );
			const { getCurrentTheme } = select( coreStore );
			const currentTheme = getCurrentTheme();
			const settings = getSettings();
			const supportsEditorStyles =
				currentTheme?.theme_supports[ 'editor-styles' ];
			// This is a temp solution until the has_theme_json value is available for the current theme.
			const hasThemeJson = settings.supportsLayout;

			return {
				dashboardLink: settings.__experimentalDashboardLink,
				isBlockTheme: currentTheme?.is_block_theme,
				isClassicThemeWithStyleBookSupport:
					! currentTheme?.is_block_theme &&
					( supportsEditorStyles || hasThemeJson ),
			};
		}, [] );

		let backPath;

		// If the current path is not the root page, find a page to back to.
		if ( path !== '/' ) {
			if ( isBlockTheme || isClassicThemeWithStyleBookSupport ) {
				// If the current theme is a block theme or a classic theme that supports StyleBook,
				// back to the Design screen.
				backPath = '/';
			} else if ( path !== '/pattern' ) {
				// If the current theme is a classic theme that does not support StyleBook,
				// back to the Patterns page.
				backPath = '/pattern';
			}
		}

		const backButtonProps = {
			href: !! backPath ? undefined : dashboardLink,
			label: !! backPath
				? __( 'Go to Site Editor' )
				: __( 'Go to the Dashboard' ),
			onClick: !! backPath
				? () => {
						history.navigate( backPath );
						navigate( 'back' );
					}
				: onExitClick,
		};

		return (
			<div className="edit-site-site-hub">
				<WCButton
					size="compact"
					ref={ ref }
					className="edit-site-site-hub__back-button"
					icon={ isRTL() ? chevronRight : chevronLeft }
					{ ...backButtonProps }
				/>
				{ pendingExit && <ExitSaveModal pendingExit={ pendingExit } /> }
			</div>
		);
	} )
);
