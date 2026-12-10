import { useRegistry, useSelect } from '@wordpress/data';
import { useState, useMemo } from '@wordpress/element';
import { __, sprintf, _x } from '@wordpress/i18n';
import { Button, Modal } from '@wordpress/components';
import { moreVertical } from '@wordpress/icons';
import { store as coreStore } from '@wordpress/core-data';
import { kebabCase } from '@wordpress/kebab-case';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of the new Menu, pending WordPress/gutenberg#76135.
	Menu,
} from '@wordpress/ui';
import { unlock } from '../../lock-unlock';
import { usePostActions } from './actions';

/**
 * A menu's items after the post's actions, in a group of their own.
 *
 * @param {Object}                                      props       Component props.
 * @param {Array<{label: string, onClick: () => void}>} props.items The items.
 * @return {React.ReactNode} The group, or nothing without items.
 */
function ExtraItems( { items } ) {
	if ( ! items.length ) {
		return null;
	}
	return (
		<Menu.Group>
			{ items.map( ( { label, onClick } ) => (
				<Menu.Item key={ label } onClick={ onClick }>
					<Menu.ItemLabel>{ label }</Menu.ItemLabel>
				</Menu.Item>
			) ) }
		</Menu.Group>
	);
}

/**
 * A menu of the actions available for a post.
 *
 * @param {Object}                                      props                     Component props.
 * @param {string}                                      props.postType            The post's type.
 * @param {number|string}                               props.postId              The post's ID.
 * @param {( ...args: unknown[] ) => void}              [props.onActionPerformed] Called after an action.
 * @param {React.ReactElement}                          [props.trigger]           Opens the menu; a "more" button by default.
 * @param {'start'|'center'|'end'}                      [props.align]             How the menu lines up with its trigger.
 * @param {React.ReactNode}                             [props.fallback]          Shown instead of the menu when no actions apply; otherwise the trigger is disabled.
 * @param {Array<{label: string, onClick: () => void}>} [props.extraItems]        More items, after the actions.
 */
export default function PostActions( {
	postType,
	postId,
	onActionPerformed,
	trigger,
	align = 'end',
	fallback,
	extraItems = [],
} ) {
	const [ activeModalAction, setActiveModalAction ] = useState( null );

	const { item, permissions } = useSelect(
		( select ) => {
			const { getEditedEntityRecord, getEntityRecordPermissions } =
				unlock( select( coreStore ) );
			return {
				item: getEditedEntityRecord( 'postType', postType, postId ),
				permissions: getEntityRecordPermissions(
					'postType',
					postType,
					postId
				),
			};
		},
		[ postId, postType ]
	);
	const itemWithPermissions = useMemo( () => {
		return {
			...item,
			permissions,
		};
	}, [ item, permissions ] );
	const allActions = usePostActions( { postType, onActionPerformed } );

	const actions = useMemo( () => {
		return allActions.filter( ( action ) => {
			return (
				! action.isEligible || action.isEligible( itemWithPermissions )
			);
		} );
	}, [ allActions, itemWithPermissions ] );

	const hasItems = actions.length > 0 || extraItems.length > 0;
	if ( ! hasItems && fallback ) {
		return fallback;
	}

	return (
		<>
			<Menu.Root>
				<Menu.Trigger
					disabled={ ! hasItems }
					render={
						trigger ?? (
							<Button
								size="small"
								icon={ moreVertical }
								label={ __( 'Actions' ) }
								accessibleWhenDisabled
								className="editor-all-actions-button"
							/>
						)
					}
				/>
				<Menu.Popup
					positioner={
						<Menu.Positioner side="bottom" align={ align } />
					}
				>
					<ActionsDropdownMenuGroup
						actions={ actions }
						items={ [ itemWithPermissions ] }
						setActiveModalAction={ setActiveModalAction }
					/>
					<ExtraItems items={ extraItems } />
				</Menu.Popup>
			</Menu.Root>
			{ !! activeModalAction && (
				<ActionModal
					action={ activeModalAction }
					items={ [ itemWithPermissions ] }
					closeModal={ () => setActiveModalAction( null ) }
				/>
			) }
		</>
	);
}

/**
 * The actions for a post, as a menu group. It reads the post only once it is
 * shown, so a list can offer every post's actions without loading each one.
 *
 * @param {Object}                                      props                   Component props.
 * @param {string}                                      props.postType          The post type.
 * @param {number}                                      props.postId            The post's id.
 * @param {(actionId: string, items: Object[]) => void} props.onActionPerformed Called after an action.
 * @param {(action: Object, items: Object[]) => void}   props.onModalAction     Called with an action that needs a dialog, and the items it acts on.
 * @return {React.ReactNode} The menu group.
 */
function PostActionsMenuGroup( {
	postType,
	postId,
	onActionPerformed,
	onModalAction,
} ) {
	const { item, permissions } = useSelect(
		( select ) => {
			const { getEditedEntityRecord, getEntityRecordPermissions } =
				unlock( select( coreStore ) );
			return {
				item: getEditedEntityRecord( 'postType', postType, postId ),
				permissions: getEntityRecordPermissions(
					'postType',
					postType,
					postId
				),
			};
		},
		[ postId, postType ]
	);
	const items = useMemo(
		() => [ { ...item, permissions } ],
		[ item, permissions ]
	);
	const allActions = usePostActions( { postType, onActionPerformed } );
	const actions = useMemo(
		() =>
			allActions.filter(
				( action ) =>
					! action.isEligible || action.isEligible( items[ 0 ] )
			),
		[ allActions, items ]
	);

	if ( ! actions.length ) {
		return null;
	}

	return (
		<ActionsDropdownMenuGroup
			actions={ actions }
			items={ items }
			setActiveModalAction={ ( action ) =>
				onModalAction( action, items )
			}
		/>
	);
}

/**
 * A menu of a post's actions, for a row in a list. Unlike `PostActions`, it
 * reads the post only while the menu is open.
 *
 * @param {Object}                                      props                     Component props.
 * @param {string}                                      props.postType            The post type.
 * @param {number}                                      [props.postId]            The post's id. Without one
 *                                                                                the menu has only its
 *                                                                                children.
 * @param {(actionId: string, items: Object[]) => void} [props.onActionPerformed] Called after an action.
 * @param {React.ReactNode}                             props.trigger             The button that opens it.
 * @param {Array<{label: string, onClick: () => void}>} [props.extraItems]        More items, after the
 *                                                                                actions. Given as data, since
 *                                                                                a menu's items have to come
 *                                                                                from its own copy of the
 *                                                                                components.
 * @return {React.ReactNode} The menu.
 */
export function PostActionsMenu( {
	postType,
	postId,
	onActionPerformed,
	trigger,
	extraItems = [],
} ) {
	const [ activeModal, setActiveModal ] = useState( null );
	return (
		<>
			<Menu.Root>
				<Menu.Trigger render={ trigger } />
				<Menu.Popup
					positioner={ <Menu.Positioner side="bottom" align="end" /> }
				>
					{ !! postId && (
						<PostActionsMenuGroup
							postType={ postType }
							postId={ postId }
							onActionPerformed={ onActionPerformed }
							onModalAction={ ( action, items ) =>
								setActiveModal( { action, items } )
							}
						/>
					) }
					<ExtraItems items={ extraItems } />
				</Menu.Popup>
			</Menu.Root>
			{ !! activeModal && (
				<ActionModal
					action={ activeModal.action }
					items={ activeModal.items }
					closeModal={ () => setActiveModal( null ) }
				/>
			) }
		</>
	);
}

// From now on all the functions on this file are copied as from the dataviews packages,
// The editor packages should not be using the dataviews packages directly,
// and the dataviews package should not be using the editor packages directly,
// so duplicating the code here seems like the least bad option.
// Keep menu label formatting in sync with DataViews' getActionLabel.

function DropdownMenuItemTrigger( { action, onClick, items } ) {
	const label =
		typeof action.label === 'string' ? action.label : action.label( items );
	const menuLabel =
		'RenderModal' in action &&
		! /(?:\s*(?:[…⋯]|[.。．]{3,}(?![.。．])))+\s*$/u.test( label )
			? sprintf(
					/* translators: %s: Action label. Use the ellipsis and spacing appropriate for your language. */
					_x( '%s…', 'menu item requiring further input' ),
					label
				)
			: label;
	return (
		<Menu.Item onClick={ onClick }>
			<Menu.ItemLabel>{ menuLabel }</Menu.ItemLabel>
		</Menu.Item>
	);
}

export function ActionModal( { action, items, closeModal } ) {
	const label =
		typeof action.label === 'string' ? action.label : action.label( items );
	return (
		<Modal
			title={ action.modalHeader || label }
			__experimentalHideHeader={ !! action.hideModalHeader }
			onRequestClose={ closeModal ?? ( () => {} ) }
			focusOnMount="firstContentElement"
			size="medium"
			overlayClassName={ `editor-action-modal editor-action-modal__${ kebabCase(
				action.id
			) }` }
		>
			<action.RenderModal items={ items } closeModal={ closeModal } />
		</Modal>
	);
}

function ActionsDropdownMenuGroup( { actions, items, setActiveModalAction } ) {
	const registry = useRegistry();
	return (
		<Menu.Group>
			{ actions.map( ( action ) => {
				return (
					<DropdownMenuItemTrigger
						key={ action.id }
						action={ action }
						onClick={ () => {
							if ( 'RenderModal' in action ) {
								setActiveModalAction( action );
								return;
							}
							action.callback( items, { registry } );
						} }
						items={ items }
					/>
				);
			} ) }
		</Menu.Group>
	);
}
