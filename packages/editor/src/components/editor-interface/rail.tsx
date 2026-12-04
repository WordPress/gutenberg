import type { ComponentType, KeyboardEvent, MouseEvent, Ref } from 'react';
import clsx from 'clsx';
import { useViewportMatch } from '@wordpress/compose';
import { useSelect, useDispatch } from '@wordpress/data';
import { createContext } from '@wordpress/element';
import { __, isRTL, sprintf } from '@wordpress/i18n';
import { closeSmall, listView, plus } from '@wordpress/icons';
import { store as keyboardShortcutsStore } from '@wordpress/keyboard-shortcuts';
import {
	ariaKeyShortcut,
	displayShortcut,
	shortcutAriaLabel,
} from '@wordpress/keycodes';
import {
	// The rail is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Button,
	Icon,
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
	Text,
	Tooltip,
} from '@wordpress/ui';
import { unlock } from '../../lock-unlock';
import { store as editorStore } from '../../store';

/**
 * A view the host adds to the rail.
 */
export interface RailView {
	id: string;
	label: string;
	icon: React.JSX.Element;
	component: ComponentType;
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
 * Whether the editor shows the rail, so the header can leave out the
 * toggles the rail takes over.
 */
export const RailContext = createContext( false );

interface RailShortcut {
	displayShortcut: string;
	ariaKeyShortcut: string;
	label: string;
}

interface RailButtonProps {
	icon: React.JSX.Element;
	label: string;
	isPressed: boolean;
	isUnavailable?: boolean;
	showLabel: boolean;
	shortcut?: RailShortcut;
	buttonRef?: Ref< HTMLButtonElement >;
	onMouseDown?: ( event: MouseEvent ) => void;
	onClick: () => void;
}

/**
 * One item in the rail. On wide screens it shows its label under its icon;
 * elsewhere it shows the icon alone, with the label in a tooltip.
 *
 * @param props               Component props.
 * @param props.icon          The item's icon.
 * @param props.label         The item's name, shown and announced.
 * @param props.isPressed     Whether what the item opens is open.
 * @param props.isUnavailable Whether the item can't be used right now.
 * @param props.showLabel     Whether to show the label under the icon.
 * @param props.shortcut      The item's keyboard shortcut, if any.
 * @param props.buttonRef     A ref to the button.
 * @param props.onMouseDown   Handles a mouse press on the button.
 * @param props.onClick       Handles the button being pressed.
 */
function RailButton( {
	icon,
	label,
	isPressed,
	isUnavailable = false,
	showLabel,
	shortcut,
	buttonRef,
	onMouseDown,
	onClick,
}: RailButtonProps ) {
	if ( ! showLabel ) {
		return (
			<IconButton
				ref={ buttonRef }
				className={ clsx( 'editor-rail__button', {
					'is-unavailable': isUnavailable,
				} ) }
				icon={ icon }
				size="compact"
				variant="minimal"
				tone="neutral"
				label={
					isUnavailable
						? sprintf(
								/* translators: %s: Name of a view, such as List View. */
								__( '%s (not available in the code editor)' ),
								label
							)
						: label
				}
				shortcut={ shortcut }
				aria-pressed={ isPressed }
				disabled={ isUnavailable }
				focusableWhenDisabled
				positioner={
					<Tooltip.Positioner side={ isRTL() ? 'left' : 'right' } />
				}
				onMouseDown={ onMouseDown }
				onClick={ onClick }
			/>
		);
	}

	// `IconButton` only ever shows its label in a tooltip, so the labelled
	// item is composed from an unstyled `Button`, which keeps its focus ring,
	// pressed state and disabled handling.
	return (
		<Button
			ref={ buttonRef }
			className={ clsx( 'editor-rail__item', {
				'is-unavailable': isUnavailable,
			} ) }
			variant="unstyled"
			tone="neutral"
			aria-pressed={ isPressed }
			aria-keyshortcuts={ shortcut?.ariaKeyShortcut }
			disabled={ isUnavailable }
			focusableWhenDisabled
			onMouseDown={ onMouseDown }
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
 * The column at the start of the editor, below the header. Each item opens a
 * view in the panel beside it: first the editor's own tools for what's being
 * edited at the top, then the views the host passes in at the bottom.
 *
 * @param props              Component props.
 * @param props.views        Views from the host.
 * @param props.openViewId   The host view that is open, if any.
 * @param props.onChangeView Opens a host view by its id, or closes it with `null`.
 */
export default function Rail( { views, openViewId, onChangeView }: RailProps ) {
	const {
		isInserterOpened,
		isListViewOpened,
		isVisualMode,
		inserterSidebarToggleRef,
		listViewToggleRef,
		listViewCombination,
	} = useSelect( ( select ) => {
		const {
			getEditorMode,
			getInserterSidebarToggleRef,
			getListViewToggleRef,
		} = unlock( select( editorStore ) );
		return {
			isInserterOpened: select( editorStore ).isInserterOpened(),
			isListViewOpened: select( editorStore ).isListViewOpened(),
			isVisualMode: getEditorMode() === 'visual',
			inserterSidebarToggleRef: getInserterSidebarToggleRef(),
			listViewToggleRef: getListViewToggleRef(),
			listViewCombination: select(
				keyboardShortcutsStore
			).getShortcutKeyCombination( 'core/editor/toggle-list-view' ),
		};
	}, [] );
	const { setIsInserterOpened, setIsListViewOpened } =
		useDispatch( editorStore );
	const showLabels = useViewportMatch( 'wide' );

	// The shortcut people can change, shown and announced as it is set now.
	const listViewShortcut =
		listViewCombination?.modifier && listViewCombination.character
			? {
					displayShortcut: displayShortcut[
						listViewCombination.modifier
					]( listViewCombination.character ),
					ariaKeyShortcut: ariaKeyShortcut[
						listViewCombination.modifier
					]( listViewCombination.character ),
					label: shortcutAriaLabel[ listViewCombination.modifier ](
						listViewCombination.character
					),
				}
			: undefined;

	return (
		<div className={ clsx( 'editor-rail', { 'has-labels': showLabels } ) }>
			<div
				className="editor-rail__group"
				role="group"
				aria-label={ __( 'Editing tools' ) }
			>
				<RailButton
					buttonRef={ inserterSidebarToggleRef }
					icon={ plus }
					/* translators: Label for the block inserter in the editor's rail; keep it short. */
					label={ __( 'Insert' ) }
					isPressed={ isInserterOpened }
					isUnavailable={ ! isVisualMode }
					showLabel={ showLabels }
					// The inserter closes when something outside it is pressed,
					// so without this pressing its item would close it and
					// reopen it.
					onMouseDown={ ( event: MouseEvent ) => {
						if ( isInserterOpened ) {
							event.preventDefault();
						}
					} }
					onClick={ () => setIsInserterOpened( ! isInserterOpened ) }
				/>
				<RailButton
					buttonRef={ listViewToggleRef }
					icon={ listView }
					/* translators: Label for List View in the editor's rail; keep it short. */
					label={ __( 'List View' ) }
					isPressed={ isListViewOpened }
					isUnavailable={ ! isVisualMode }
					showLabel={ showLabels }
					shortcut={ listViewShortcut }
					onClick={ () => setIsListViewOpened( ! isListViewOpened ) }
				/>
			</div>
			{ views.length > 0 && (
				<div
					className="editor-rail__group is-site"
					role="group"
					aria-label={ __( 'Site' ) }
				>
					{ views.map( ( view ) => {
						const isOpen = openViewId === view.id;
						return (
							<RailButton
								key={ view.id }
								icon={ view.icon }
								label={ view.label }
								isPressed={ isOpen }
								showLabel={ showLabels }
								onClick={ () => {
									if ( isOpen ) {
										onChangeView( null );
										return;
									}
									setIsInserterOpened( false );
									setIsListViewOpened( false );
									onChangeView( view.id );
								} }
							/>
						);
					} ) }
				</div>
			) }
		</div>
	);
}

/**
 * The panel a host view renders into, where the inserter and List View open.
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
			<div className="editor-rail-panel__header">
				<Text variant="heading-md" render={ <h2 /> }>
					{ view.label }
				</Text>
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
			<div className="editor-rail-panel__content">
				<ViewComponent />
			</div>
		</div>
	);
}
