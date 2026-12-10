import type { ComponentType, KeyboardEvent, RefObject } from 'react';
import clsx from 'clsx';
import { createContext } from '@wordpress/element';
import { __, isRTL, sprintf } from '@wordpress/i18n';
import { closeSmall } from '@wordpress/icons';
import {
	// The rail is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Button,
	Icon,
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
	Text,
	Tooltip,
	VisuallyHidden,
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
	/**
	 * Whether the view leads with a title of its own, so its panel's
	 * heading is only for assistive technology, and it has no header row.
	 */
	hasOwnTitle?: boolean;
}

/**
 * The host's views for the rail, which of them is open, and how to change it.
 */
export interface RailProps {
	views: RailView[];
	openViewId: string | null;
	onChangeView: ( id: string | null ) => void;
}

/**
 * The header's Site toggle, which shows and hides the rail with its open
 * view. `null` when the editor has no rail.
 */
export interface RailToggle {
	isOpen: boolean;
	toggle: () => void;
	toggleRef: RefObject< HTMLButtonElement | null >;
}

export const RailContext = createContext< RailToggle | null >( null );

interface RailButtonProps {
	icon: React.JSX.Element;
	label: string;
	isPressed: boolean;
	showLabel: boolean;
	onClick: () => void;
}

/**
 * One item in the rail. On wide screens it shows its label under its icon;
 * elsewhere it shows the icon alone, with the label in a tooltip.
 *
 * @param props           Component props.
 * @param props.icon      The item's icon.
 * @param props.label     The item's name, shown and announced.
 * @param props.isPressed Whether the item's view is open.
 * @param props.showLabel Whether to show the label under the icon.
 * @param props.onClick   Handles the button being pressed.
 */
function RailButton( {
	icon,
	label,
	isPressed,
	showLabel,
	onClick,
}: RailButtonProps ) {
	if ( ! showLabel ) {
		return (
			<IconButton
				className="editor-rail__button"
				icon={ icon }
				size="compact"
				variant="minimal"
				tone="neutral"
				label={ label }
				aria-pressed={ isPressed }
				positioner={
					<Tooltip.Positioner side={ isRTL() ? 'left' : 'right' } />
				}
				onClick={ onClick }
			/>
		);
	}

	// `IconButton` only ever shows its label in a tooltip, so the labelled
	// item is composed from an unstyled `Button`, which keeps its focus ring
	// and pressed state.
	return (
		<Button
			className="editor-rail__item"
			variant="unstyled"
			tone="neutral"
			aria-pressed={ isPressed }
			onClick={ onClick }
		>
			<span className="editor-rail__item-icon">
				<Icon icon={ icon } size={ 24 } />
			</span>
			<span className="editor-rail__item-label">{ label }</span>
		</Button>
	);
}

/**
 * The column of the site's views at the start of the editor, shown by the
 * header's Site toggle. Each item opens its view in the panel beside it.
 *
 * @param props              Component props.
 * @param props.views        Views from the host.
 * @param props.openViewId   The view that is open.
 * @param props.onChangeView Opens a view by its id.
 * @param props.showLabels   Whether to show each item's label under its icon.
 */
export default function Rail( {
	views,
	openViewId,
	onChangeView,
	showLabels = false,
}: RailProps & { showLabels?: boolean } ) {
	return (
		<div className={ clsx( 'editor-rail', { 'has-labels': showLabels } ) }>
			{ views.map( ( view ) => (
				<RailButton
					key={ view.id }
					icon={ view.icon }
					label={ view.label }
					isPressed={ openViewId === view.id }
					showLabel={ showLabels }
					onClick={ () => onChangeView( view.id ) }
				/>
			) ) }
		</div>
	);
}

/**
 * The panel a host view renders into, beside the rail.
 *
 * @param props         Component props.
 * @param props.view    The view to show.
 * @param props.onClose Closes the view. Without it, the panel has no close
 *                      button and Escape leaves it open.
 */
export function RailViewPanel( {
	view,
	onClose,
}: {
	view: RailView;
	onClose?: () => void;
} ) {
	const ViewComponent = view.component;
	const ViewActions = view.actions;
	return (
		// eslint-disable-next-line jsx-a11y/no-static-element-interactions
		<div
			className="editor-rail-panel"
			onKeyDown={ ( event: KeyboardEvent ) => {
				if (
					onClose &&
					event.key === 'Escape' &&
					! event.defaultPrevented
				) {
					event.preventDefault();
					onClose();
				}
			} }
		>
			{ view.hasOwnTitle && (
				<VisuallyHidden render={ <h2 /> }>
					{ view.label }
				</VisuallyHidden>
			) }
			<div
				className="editor-rail-panel__header"
				hidden={ view.hasOwnTitle && ! ViewActions && ! onClose }
			>
				{ ! view.hasOwnTitle && (
					<Text variant="heading-md" render={ <h2 /> }>
						{ view.label }
					</Text>
				) }
				<div className="editor-rail-panel__header-actions">
					{ ViewActions && <ViewActions /> }
					{ onClose && (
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
			</div>
			<div className="editor-rail-panel__content">
				<ViewComponent />
			</div>
		</div>
	);
}
