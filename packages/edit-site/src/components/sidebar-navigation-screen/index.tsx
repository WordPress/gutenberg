import { __experimentalHeading as Heading } from '@wordpress/components';
import { Badge, Stack } from '@wordpress/ui';
import { decodeEntities } from '@wordpress/html-entities';
import { isRTL, __, sprintf } from '@wordpress/i18n';
import { chevronRight, chevronLeft } from '@wordpress/icons';
import {
	store as coreStore,
	privateApis as coreDataPrivateApis,
} from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { privateApis as routerPrivateApis } from '@wordpress/router';
import { useContext } from '@wordpress/element';
import { store as editSiteStore } from '../../store';
import { unlock } from '../../lock-unlock';
import SidebarButton from '../sidebar-button';
import { ExitSaveModal } from '../save-panel';
import { currentlyPreviewingTheme } from '../../utils/is-previewing-theme';
import { SidebarNavigationContext } from '../sidebar';
import type { SidebarNavigationScreenProps } from './types';

const { useHistory, useLocation } = unlock( routerPrivateApis );
const { useExitWithUnsavedChanges } = unlock( coreDataPrivateApis );

export default function SidebarNavigationScreen( {
	isRoot,
	title,
	actions,
	content,
	description,
	backPath: backPathProp,
}: SidebarNavigationScreenProps ) {
	const { dashboardLink, dashboardLinkText, previewingThemeName } = useSelect(
		( select ) => {
			const { getSettings } = unlock( select( editSiteStore ) );
			const currentlyPreviewingThemeId = currentlyPreviewingTheme();
			return {
				dashboardLink: getSettings().__experimentalDashboardLink,
				dashboardLinkText:
					getSettings().__experimentalDashboardLinkText,
				// Do not call `getTheme` with null, it will cause a request to
				// the server.
				previewingThemeName: currentlyPreviewingThemeId
					? decodeEntities(
							select( coreStore ).getTheme(
								currentlyPreviewingThemeId as string
							)?.name?.rendered ?? ''
						)
					: undefined,
			};
		},
		[]
	);
	const location = useLocation();
	const history = useHistory();
	const { navigate } = useContext( SidebarNavigationContext );
	const backPath = backPathProp ?? location.state?.backPath;
	const icon = isRTL() ? chevronRight : chevronLeft;
	const { onExitClick, pendingExit } = useExitWithUnsavedChanges();

	return (
		<>
			<Stack
				direction="column"
				className="edit-site-sidebar-navigation-screen__main"
			>
				<Stack
					gap="md"
					align="flex-start"
					className="edit-site-sidebar-navigation-screen__title-icon"
				>
					{ ! isRoot && (
						<SidebarButton
							onClick={ () => {
								history.navigate( backPath );
								navigate( 'back' );
							} }
							icon={ icon }
							label={ __( 'Back' ) }
							showTooltip={ false }
						/>
					) }
					{ isRoot && (
						<SidebarButton
							icon={ icon }
							label={
								dashboardLinkText || __( 'Go to the Dashboard' )
							}
							href={ dashboardLink }
							onClick={ onExitClick }
						/>
					) }
					{ pendingExit && (
						<ExitSaveModal pendingExit={ pendingExit } />
					) }
					<Heading
						className="edit-site-sidebar-navigation-screen__title"
						level={ 1 }
						size={ 20 }
					>
						{ title }
					</Heading>
					{ actions && (
						<div className="edit-site-sidebar-navigation-screen__actions">
							{ actions }
						</div>
					) }
				</Stack>
				<div className="edit-site-sidebar-navigation-screen__content-area">
					<div className="edit-site-sidebar-navigation-screen__content">
						{ /* A row Stack gives the badge a block-level box of
						     its own: left inline, its vertical padding would
						     overlap the text that follows. */ }
						{ previewingThemeName && (
							<Stack className="edit-site-sidebar-navigation-screen__preview-badge">
								<Badge intent="informational">
									{ sprintf(
										/* translators: %s: Theme name. */
										__( 'Previewing %s' ),
										previewingThemeName
									) }
								</Badge>
							</Stack>
						) }
						{ description && (
							<div className="edit-site-sidebar-navigation-screen__description">
								{ description }
							</div>
						) }
						{ content }
					</div>
				</div>
			</Stack>
		</>
	);
}
