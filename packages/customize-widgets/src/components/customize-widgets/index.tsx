import { getAdminThemeColors } from '@wordpress/admin-ui';
import {
	useState,
	useEffect,
	useRef,
	createPortal,
	useMemo,
} from '@wordpress/element';
import { SlotFillProvider, Popover as WCPopover } from '@wordpress/components';
import { ThemeProvider } from '@wordpress/theme';
import { useEnableWpCompatOverlaySlot } from '@wordpress/ui';
import type { RefObject } from 'react';
import ErrorBoundary from '../error-boundary';
import SidebarBlockEditor from '../sidebar-block-editor';
import FocusControl from '../focus-control';
import SidebarControls from '../sidebar-controls';
import useClearSelectedBlock from './use-clear-selected-block';
import type { SidebarControl } from '../../types';
import type { CustomizeWidgetsProps } from './types';

export default function CustomizeWidgets( {
	api,
	sidebarControls,
	blockEditorSettings,
}: CustomizeWidgetsProps ) {
	const [ activeSidebarControl, setActiveSidebarControl ] =
		useState< SidebarControl | null >( null );
	const parentContainer = document.getElementById(
		'customize-theme-controls'
	);
	const popoverRef = useRef< HTMLDivElement >( undefined );
	const adminPrimary = useMemo( () => getAdminThemeColors().primary, [] );

	// `useClearSelectedBlock` relies on the slot marker to spot overlays.
	useEnableWpCompatOverlaySlot();
	useClearSelectedBlock( activeSidebarControl, popoverRef );

	useEffect( () => {
		const unsubscribers = sidebarControls.map( ( sidebarControl ) =>
			sidebarControl.subscribe( ( expanded ) => {
				if ( expanded ) {
					setActiveSidebarControl( sidebarControl );
				}
			} )
		);

		return () => {
			unsubscribers.forEach( ( unsubscriber ) => unsubscriber() );
		};
	}, [ sidebarControls ] );

	const activeSidebar =
		activeSidebarControl &&
		createPortal(
			<ErrorBoundary>
				<SidebarBlockEditor
					key={ activeSidebarControl.id }
					blockEditorSettings={ blockEditorSettings }
					sidebar={ activeSidebarControl.sidebarAdapter }
					inserter={ activeSidebarControl.inserter }
					inspector={ activeSidebarControl.inspector }
				/>
			</ErrorBoundary>,
			activeSidebarControl.container[ 0 ]
		);

	// We have to portal this to the parent of both the editor and the inspector,
	// so that the popovers will appear above both of them.
	const popover =
		parentContainer &&
		createPortal(
			<div
				className="customize-widgets-popover"
				ref={ popoverRef as RefObject< HTMLDivElement > }
			>
				<WCPopover.Slot />
			</div>,
			parentContainer
		);

	return (
		<SlotFillProvider>
			<ThemeProvider isRoot color={ { primary: adminPrimary } }>
				<SidebarControls
					sidebarControls={ sidebarControls }
					activeSidebarControl={ activeSidebarControl }
				>
					<FocusControl
						api={ api }
						sidebarControls={ sidebarControls }
					>
						{ activeSidebar }
						{ popover }
					</FocusControl>
				</SidebarControls>
			</ThemeProvider>
		</SlotFillProvider>
	);
}
