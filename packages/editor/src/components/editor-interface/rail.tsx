import type { ComponentType, KeyboardEvent } from 'react';
import { useViewportMatch } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { closeSmall } from '@wordpress/icons';
import {
	// The panel is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
	Text,
} from '@wordpress/ui';

/**
 * The id of Styles, the view the editor adds to the rail itself.
 */
export const STYLES_RAIL_VIEW_ID = 'styles';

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
 * A document of the site: a post, a page, a pattern, a template.
 */
export interface DocumentReference {
	postType: string;
	id: string | number;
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
	 * The documents edited most recently, the latest first. They are listed
	 * before the rest when all of the site's documents are previewed.
	 */
	recentDocuments?: DocumentReference[];
	/**
	 * Opens a document in the editor. With it, the editor can preview all of
	 * the site's documents while Styles is open, and open the one chosen.
	 */
	onOpenDocument?: ( document: DocumentReference ) => void;
	/**
	 * Opens the site's homepage in the editor. With it and `onOpenDocument`,
	 * the links of a previewed page or post can be followed, the ones to
	 * the homepage included.
	 */
	onOpenHomepage?: () => void;
	/**
	 * Whether the document is open as the site's homepage, and not chosen
	 * for itself. Its links can then be followed even where a template
	 * draws it.
	 */
	isHomepage?: boolean;
	/**
	 * Goes back and ahead between the documents that were previewed, as a
	 * browser does between pages. Each is missing when there is nowhere to
	 * go. Without this, the preview has no buttons for it.
	 */
	previewHistory?: {
		onPrevious?: () => void;
		onNext?: () => void;
	};
}

/**
 * The panel a host view renders into, beside the rail.
 *
 * The panel has no button to close it: the host's navigation and the
 * editor's Edit button do that, and so does Escape. On a small screen the
 * panel takes the editor's place, Edit button included, so there it has one.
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
	const hasCloseButton = useViewportMatch( 'medium', '<' );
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
					<Text variant="heading-lg" render={ <h2 /> }>
						{ view.label }
					</Text>
					{ ( ViewActions || hasCloseButton ) && (
						<div className="editor-rail-panel__header-actions">
							{ ViewActions && <ViewActions /> }
							{ hasCloseButton && (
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
							) }
						</div>
					) }
				</div>
				<div className="editor-rail-panel__content">
					<ViewComponent />
				</div>
			</div>
		</div>
	);
}
