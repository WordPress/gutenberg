import type { ComponentType, KeyboardEvent, MouseEvent } from 'react';
import clsx from 'clsx';
import { useSelect, useDispatch } from '@wordpress/data';
import { createContext } from '@wordpress/element';
import { __, _x, isRTL, sprintf } from '@wordpress/i18n';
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

/**
 * The column of icons at the start of the editor, below the header. Each
 * opens a view in the panel beside it, where the inserter and List View open:
 * the views the host passes in, then the editor's own.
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

	const positioner = (
		<Tooltip.Positioner side={ isRTL() ? 'left' : 'right' } />
	);
	const unavailable = ( label: string ) =>
		sprintf(
			/* translators: %s: Name of a view, such as List View. */
			__( '%s (not available in the code editor)' ),
			label
		);

	const inserterLabel = _x(
		'Block Inserter',
		'Generic label for block inserter button'
	);
	/* translators: button label text should, if possible, be under 16 characters. */
	const listViewLabel = __( 'Document Overview' );

	return (
		<div className="editor-rail">
			{ views.map( ( view ) => {
				const isOpen = openViewId === view.id;
				return (
					<IconButton
						key={ view.id }
						className="editor-rail__button"
						icon={ view.icon }
						size="compact"
						variant="minimal"
						tone="neutral"
						label={ view.label }
						aria-pressed={ isOpen }
						positioner={ positioner }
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
			<IconButton
				ref={ inserterSidebarToggleRef }
				className={ clsx( 'editor-rail__button', {
					'is-unavailable': ! isVisualMode,
				} ) }
				icon={ plus }
				size="compact"
				variant="minimal"
				tone="neutral"
				label={
					isVisualMode ? inserterLabel : unavailable( inserterLabel )
				}
				aria-pressed={ isInserterOpened }
				disabled={ ! isVisualMode }
				focusableWhenDisabled
				positioner={ positioner }
				// The inserter closes when something outside it is pressed, so
				// without this pressing its icon would close it and reopen it.
				onMouseDown={ ( event: MouseEvent ) => {
					if ( isInserterOpened ) {
						event.preventDefault();
					}
				} }
				onClick={ () => setIsInserterOpened( ! isInserterOpened ) }
			/>
			<IconButton
				ref={ listViewToggleRef }
				className={ clsx( 'editor-rail__button', {
					'is-unavailable': ! isVisualMode,
				} ) }
				icon={ listView }
				size="compact"
				variant="minimal"
				tone="neutral"
				label={
					isVisualMode ? listViewLabel : unavailable( listViewLabel )
				}
				shortcut={ listViewShortcut }
				aria-pressed={ isListViewOpened }
				disabled={ ! isVisualMode }
				focusableWhenDisabled
				positioner={ positioner }
				onClick={ () => setIsListViewOpened( ! isListViewOpened ) }
			/>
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
