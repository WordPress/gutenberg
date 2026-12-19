import type { ComponentType, ReactNode } from 'react';
import { Button as WCButton } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { __, isRTL } from '@wordpress/i18n';
import { closeSmall } from '@wordpress/icons';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

/**
 * A view in the Site panel, which the editor that adds the panel provides.
 */
export interface SitePanelView {
	id: string;
	label: string;
	icon: React.JSX.Element;
	/**
	 * The view, which leads with a `SitePanelHeader`.
	 */
	component: ComponentType;
}

/**
 * The header of a view in the Site panel: its title, its own buttons, and a
 * button to close the panel.
 *
 * @param props          Component props.
 * @param props.title    The view's title.
 * @param props.children The view's own buttons.
 */
export function SitePanelHeader( {
	title,
	children,
}: {
	title: string;
	children?: ReactNode;
} ) {
	const { setSitePanel } = unlock( useDispatch( editorStore ) );
	return (
		<div className="editor-site-panel__header">
			<h2 className="editor-site-panel__title">{ title }</h2>
			<div className="editor-site-panel__actions">
				{ children }
				<WCButton
					size="compact"
					icon={ closeSmall }
					label={ __( 'Close' ) }
					onClick={ () => setSitePanel( false ) }
				/>
			</div>
		</div>
	);
}

/**
 * The Site panel: a rail of the site's views, and the open view beside it.
 * It shares its place at the start of the editor with the inserter and List
 * View.
 *
 * @param props       Component props.
 * @param props.views The views, in the rail's order.
 */
export default function SitePanel( { views }: { views: SitePanelView[] } ) {
	const viewId = useSelect(
		( select ) => unlock( select( editorStore ) ).getSitePanelView(),
		[]
	);
	const { setSitePanel } = unlock( useDispatch( editorStore ) );
	// The editor only adds the panel when it has views.
	const view = views.find( ( { id } ) => id === viewId ) ?? views[ 0 ];
	const View = view.component;

	return (
		<div className="editor-site-panel">
			<div
				className="editor-site-panel__rail"
				role="group"
				aria-label={ __( 'Site' ) }
			>
				{ views.map( ( { id, label, icon } ) => (
					<WCButton
						key={ id }
						size="compact"
						icon={ icon }
						label={ label }
						isPressed={ id === view.id }
						tooltipPosition={
							isRTL() ? 'middle left' : 'middle right'
						}
						onClick={ () => setSitePanel( true, id ) }
					/>
				) ) }
			</div>
			<div className="editor-site-panel__view">
				<View />
			</div>
		</div>
	);
}
