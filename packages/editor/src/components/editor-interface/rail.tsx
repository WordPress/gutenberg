import type { ComponentType, KeyboardEvent } from 'react';
import { __, sprintf } from '@wordpress/i18n';
import { closeSmall } from '@wordpress/icons';
import {
	// The panel is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
	Text,
} from '@wordpress/ui';

/**
 * A view the host adds to the rail.
 */
export interface RailView {
	id: string;
	label: string;
	icon: React.JSX.Element;
	component: ComponentType;
	/**
	 * Buttons of the view's own, shown in its panel's header.
	 */
	actions?: ComponentType;
}

/**
 * The views of the host's rail, which of them is open, and how to change it.
 * The host draws the rail itself; the editor shows the open view's panel.
 */
export interface RailProps {
	views: RailView[];
	openViewId: string | null;
	onChangeView: ( id: string | null ) => void;
	/**
	 * Closes the open view from its panel, for a host that hands focus back
	 * to the rail.
	 */
	onCloseView?: () => void;
	/**
	 * Where the host wants the open view's panel drawn. Without one, the
	 * panel shows in the editor's secondary sidebar.
	 */
	panelContainer?: HTMLElement | null;
	/**
	 * Go to the document previewed before, or after, the one that is shown.
	 * The editor only previews the document while a view is open.
	 */
	onBack?: () => void;
	onForward?: () => void;
}

/**
 * The panel a host view renders into, beside the rail.
 *
 * @param props         Component props.
 * @param props.view    The view to show.
 * @param props.onClose Closes the view.
 */
export function RailViewPanel( {
	view,
	onClose,
}: {
	view: RailView;
	onClose: () => void;
} ) {
	const ViewComponent = view.component;
	const ViewActions = view.actions;
	return (
		// eslint-disable-next-line jsx-a11y/no-static-element-interactions
		<div
			className="editor-rail-panel"
			onKeyDown={ ( event: KeyboardEvent ) => {
				if ( event.key === 'Escape' && ! event.defaultPrevented ) {
					event.preventDefault();
					onClose();
				}
			} }
		>
			<div
				className="editor-rail-panel__region"
				role="region"
				aria-label={ view.label }
			>
				<div className="editor-rail-panel__header">
					<Text variant="heading-md" render={ <h2 /> }>
						{ view.label }
					</Text>
					<div className="editor-rail-panel__header-actions">
						{ ViewActions && <ViewActions /> }
						<IconButton
							icon={ closeSmall }
							size="compact"
							variant="minimal"
							tone="neutral"
							label={ sprintf(
								/* translators: %s: Name of a view, such as Pages. */
								__( 'Close %s' ),
								view.label
							) }
							onClick={ onClose }
						/>
					</div>
				</div>
				<div className="editor-rail-panel__content">
					<ViewComponent />
				</div>
			</div>
		</div>
	);
}
