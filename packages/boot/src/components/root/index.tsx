import clsx from 'clsx';
import { privateApis as routePrivateApis } from '@wordpress/route';
import { privateApis as coreDataPrivateApis } from '@wordpress/core-data';
import { SnackbarNotices } from '@wordpress/notices';
import { useViewportMatch, useReducedMotion } from '@wordpress/compose';
import {
	__unstableMotion as motion,
	__unstableAnimatePresence as AnimatePresence,
	Button,
	SlotFillProvider,
} from '@wordpress/components';
import { menu } from '@wordpress/icons';
import { useState, useEffect, useMemo } from '@wordpress/element';
import { __, isRTL } from '@wordpress/i18n';
import { Page, getAdminThemeColors } from '@wordpress/admin-ui';
import { Tooltip } from '@wordpress/ui';
import { ThemeProvider } from '@wordpress/theme';
import Sidebar from '../sidebar';
import { useRail } from '../rail';
import SiteRail from '../site-rail';
import { AdminBarMenu } from '../site-rail/menu';
import { getAdminBarBackground } from '../site-rail/admin-bar';
import { RailPanelContext } from '../site-rail/panel-context';
import {
	PreviewHistoryContext,
	usePreviewHistory,
} from '../site-rail/use-preview-history';
import { DocumentHistoryTracker } from '../site-rail/use-recent-documents';
import SavePanel from '../save-panel';
import CanvasRenderer from '../canvas-renderer';
import ErrorBoundary from '../error-boundary';
import PluginArea from '../plugin-area';
import useRouteTitle from '../app/use-route-title';
import useRouteFocus from '../app/use-route-focus';
import { unlock } from '../../lock-unlock';
import type { CanvasData } from '../../store/types';
import useSyncBodyBackground from './use-sync-body-background';
import { CONTENT_COLOR } from './content-color';
import styles from './style.module.scss';

const { useLocation, useMatches, Outlet } = unlock( routePrivateApis );
const { UnsavedChangesWarning } = unlock( coreDataPrivateApis );

export default function Root() {
	const matches = useMatches();
	const location = useLocation();
	const currentMatch = matches[ matches.length - 1 ];
	const routeCanvas = ( currentMatch?.loaderData as any )?.canvas as
		CanvasData | null | undefined;
	/*
	 * A page that registers views shows them as sections in a rail, in place
	 * of the navigation sidebar. The canvas always holds the full editor
	 * rather than a preview to click through; the editor itself steps back
	 * to a preview while a section is open beside it.
	 */
	const rail = useRail();
	const hasRail = !! rail;
	const canvas =
		hasRail && routeCanvas
			? { ...routeCanvas, isPreview: false }
			: routeCanvas;
	// The sections open beside the editor, and need it to draw themselves.
	const hasEditor = !! canvas || canvas === null;
	const isRailPanelShown = !! rail?.openViewId && hasEditor;
	// An open section brings the rail with it, where its changes are saved.
	const isRailShown = !! rail?.isShown || isRailPanelShown;
	const previewHistory = usePreviewHistory( isRailPanelShown );
	const [ railPanel, setRailPanel ] = useState< HTMLElement | null >( null );
	const routeContentModule = ( currentMatch?.loaderData as any )
		?.routeContentModule as string | undefined;
	const isFullScreen = canvas && ! canvas.isPreview;

	useRouteTitle();

	// Mobile sidebar state
	const isMobileViewport = useViewportMatch( 'medium', '<' );
	const [ isMobileSidebarOpen, setIsMobileSidebarOpen ] = useState( false );
	const disableMotion = useReducedMotion();
	// Close mobile sidebar on viewport resize and path change
	useEffect( () => {
		setIsMobileSidebarOpen( false );
	}, [ location.pathname, isMobileViewport ] );

	const themeColors = useMemo( getAdminThemeColors, [] );
	// A page with a rail has dark chrome, in the admin bar's own color, so
	// the bar, the rail under it and what shows around the editor are one
	// surface. The admin color scheme still gives it its accent.
	const chromeColors = useMemo( () => {
		const background = hasRail ? getAdminBarBackground() : undefined;
		return background ? { ...themeColors, background } : themeColors;
	}, [ hasRail, themeColors ] );

	const layoutRef = useSyncBodyBackground();
	useRouteFocus( layoutRef );

	return (
		<SlotFillProvider>
			<Tooltip.Provider>
				<PluginArea />
				<ThemeProvider
					isRoot
					color={ { ...themeColors, background: '#f8f8f8' } }
				>
					<ThemeProvider color={ chromeColors }>
						<div
							ref={ layoutRef }
							className={ clsx( styles.layout, {
								[ styles[ 'has-canvas' ] ]:
									!! canvas || canvas === null,
								[ styles[ 'has-full-canvas' ] ]: isFullScreen,
								[ styles[ 'has-rail-chrome' ] ]: hasRail,
								[ styles[ 'has-site-rail' ] ]: isRailShown,
								[ styles[ 'has-rail-panel' ] ]:
									isRailPanelShown,
							} ) }
						>
							<UnsavedChangesWarning />
							<SavePanel />
							{ /*
							 * Snackbars float over the content, so they take its colors
							 * and shadow strength instead of the admin color scheme's.
							 * On narrow desktop screens, they can also cover part of the
							 * sidebar, where their focus ring has low contrast.
							 */ }
							<ThemeProvider color={ CONTENT_COLOR }>
								<SnackbarNotices
									className={ styles[ 'notices-snackbar' ] }
								/>
							</ThemeProvider>
							{ ! hasRail && isMobileViewport && (
								<Page.SidebarToggleFill>
									<Button
										icon={ menu }
										onClick={ () =>
											setIsMobileSidebarOpen( true )
										}
										label={ __( 'Open navigation panel' ) }
										size="compact"
									/>
								</Page.SidebarToggleFill>
							) }
							{ /* Mobile Sidebar Backdrop */ }
							<AnimatePresence>
								{ ! hasRail &&
									isMobileViewport &&
									isMobileSidebarOpen &&
									! isFullScreen && (
										<motion.div
											initial={ { opacity: 0 } }
											animate={ { opacity: 1 } }
											exit={ { opacity: 0 } }
											transition={ {
												type: 'tween',
												duration: disableMotion
													? 0
													: 0.2,
												ease: 'easeOut',
											} }
											className={
												styles[ 'sidebar-backdrop' ]
											}
											onClick={ () =>
												setIsMobileSidebarOpen( false )
											}
											onKeyDown={ ( event ) => {
												if ( event.key === 'Escape' ) {
													setIsMobileSidebarOpen(
														false
													);
												}
											} }
											role="button"
											tabIndex={ -1 }
											aria-label={ __(
												'Close navigation panel'
											) }
										/>
									) }
							</AnimatePresence>
							{ /* Mobile Sidebar */ }
							<AnimatePresence>
								{ ! hasRail &&
									isMobileViewport &&
									isMobileSidebarOpen &&
									! isFullScreen && (
										<motion.div
											initial={ {
												x: isRTL() ? '100%' : '-100%',
											} }
											animate={ { x: 0 } }
											exit={ {
												x: isRTL() ? '100%' : '-100%',
											} }
											transition={ {
												type: 'tween',
												duration: disableMotion
													? 0
													: 0.2,
												ease: 'easeOut',
											} }
											className={ clsx(
												styles.sidebar,
												styles[ 'is-mobile' ]
											) }
										>
											<Sidebar />
										</motion.div>
									) }
							</AnimatePresence>
							{ /* Desktop Sidebar */ }
							{ ! hasRail &&
								! isMobileViewport &&
								! isFullScreen && (
									<div className={ styles.sidebar }>
										<Sidebar />
									</div>
								) }
							{ rail && (
								<AdminBarMenu
									rail={ rail }
									hasSections={ hasEditor }
									isEditing={ hasEditor }
								/>
							) }
							{ rail && <DocumentHistoryTracker /> }
							{ rail && isRailShown && (
								<SiteRail
									rail={ rail }
									hasSections={ hasEditor }
								/>
							) }
							{ rail && (
								<ThemeProvider color={ CONTENT_COLOR }>
									<div
										ref={ setRailPanel }
										className={ styles[ 'rail-panel' ] }
									/>
								</ThemeProvider>
							) }
							<PreviewHistoryContext.Provider
								value={ previewHistory }
							>
								<RailPanelContext.Provider value={ railPanel }>
									<div className={ styles.surfaces }>
										<ThemeProvider color={ CONTENT_COLOR }>
											<Outlet />
											{ /* Render Canvas in Root to prevent remounting on route changes */ }
											{ ( canvas || canvas === null ) && (
												<div
													className={ clsx(
														styles.canvas,
														{
															[ styles[
																'has-mobile-drawer'
															] ]:
																canvas?.isPreview &&
																isMobileViewport,
														}
													) }
												>
													{ canvas?.isPreview &&
														isMobileViewport && (
															<div
																className={
																	styles[
																		'mobile-sidebar-drawer'
																	]
																}
															>
																<Button
																	icon={
																		menu
																	}
																	onClick={ () =>
																		setIsMobileSidebarOpen(
																			true
																		)
																	}
																	label={ __(
																		'Open navigation panel'
																	) }
																	size="compact"
																/>
															</div>
														) }
													<ErrorBoundary>
														<CanvasRenderer
															canvas={ canvas }
															routeContentModule={
																routeContentModule
															}
														/>
													</ErrorBoundary>
												</div>
											) }
										</ThemeProvider>
									</div>
								</RailPanelContext.Provider>
							</PreviewHistoryContext.Provider>
						</div>
					</ThemeProvider>
				</ThemeProvider>
			</Tooltip.Provider>
		</SlotFillProvider>
	);
}
