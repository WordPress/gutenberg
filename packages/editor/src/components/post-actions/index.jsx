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
 * A menu of the actions available for a post.
 *
 * @param {Object}                         props                     Component props.
 * @param {string}                         props.postType            The post's type.
 * @param {number|string}                  props.postId              The post's ID.
 * @param {( ...args: unknown[] ) => void} [props.onActionPerformed] Called after an action.
 * @param {React.ReactElement}             [props.trigger]           Opens the menu; a "more" button by default.
 * @param {'start'|'center'|'end'}         [props.align]             How the menu lines up with its trigger.
 * @param {React.ReactNode}                [props.fallback]          Shown instead of the menu when no actions apply; otherwise the trigger is disabled.
 */
export default function PostActions( {
	postType,
	postId,
	onActionPerformed,
	trigger,
	align = 'end',
	fallback,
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

	if ( ! actions.length && fallback ) {
		return fallback;
	}

	return (
		<>
			<Menu.Root>
				<Menu.Trigger
					disabled={ ! actions.length }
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
