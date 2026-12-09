import { useRegistry, useSelect } from '@wordpress/data';
import { useState, useMemo } from '@wordpress/element';
import { __, sprintf, _x } from '@wordpress/i18n';
import { Button as WCButton, Modal } from '@wordpress/components';
import { moreVertical } from '@wordpress/icons';
import { store as coreStore } from '@wordpress/core-data';
import { kebabCase } from '@wordpress/kebab-case';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of the new Menu, pending WordPress/gutenberg#76135.
	Menu,
} from '@wordpress/ui';
import { unlock } from '../../lock-unlock';
import { useIsPostSettingLocked } from '../suggestion-mode/use-locked-post-field';
import { usePostActions } from './actions';
import type { OnActionPerformed } from './types';

/*
 * Suggestion mode proposes changes to the post. Trashing or deleting it, and
 * changing which page is the homepage or posts page (a site setting), are not
 * changes a reviewer could accept, so they are not offered while suggesting.
 * See issue #73411.
 */
const SUGGEST_LOCKED_ACTIONS = [
	'move-to-trash',
	'permanently-delete',
	'delete-post',
	'set-as-homepage',
	'set-as-posts-page',
];

type ActionItem = ReturnType< typeof usePostActions >[ number ];
type ModalActionItem = Extract< ActionItem, { RenderModal: unknown } >;

export default function PostActions< Item = any >( {
	postType,
	postId,
	onActionPerformed,
}: {
	postType?: string;
	postId?: string | number;
	onActionPerformed?: OnActionPerformed< Item >;
} ) {
	const [ activeModalAction, setActiveModalAction ] =
		useState< ModalActionItem | null >( null );

	const { item, permissions } = useSelect(
		( select ) => {
			const { getEditedEntityRecord, getEntityRecordPermissions } =
				unlock( select( coreStore ) );
			return {
				item: getEditedEntityRecord( 'postType', postType!, postId! ),
				permissions: getEntityRecordPermissions(
					'postType',
					postType!,
					postId!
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
	const allActions = usePostActions( {
		postType: postType!,
		onActionPerformed,
	} );
	const isSuggesting = useIsPostSettingLocked();

	const actions = useMemo( () => {
		return allActions.filter( ( action ) => {
			if (
				isSuggesting &&
				SUGGEST_LOCKED_ACTIONS.includes( action.id )
			) {
				return false;
			}
			return (
				! action.isEligible || action.isEligible( itemWithPermissions )
			);
		} );
	}, [ allActions, itemWithPermissions, isSuggesting ] );

	return (
		<>
			<Menu.Root>
				<Menu.Trigger
					disabled={ ! actions.length }
					render={
						<WCButton
							size="small"
							icon={ moreVertical }
							label={ __( 'Actions' ) }
							accessibleWhenDisabled
							className="editor-all-actions-button"
						/>
					}
				/>
				<Menu.Popup
					positioner={ <Menu.Positioner side="bottom" align="end" /> }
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

function DropdownMenuItemTrigger( {
	action,
	onClick,
	items,
}: {
	action: ActionItem;
	onClick: () => void;
	items: unknown[];
} ) {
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
		<Menu.Item
			onClick={ onClick }
			aria-haspopup={ 'RenderModal' in action ? 'dialog' : undefined }
		>
			<Menu.ItemLabel>{ menuLabel }</Menu.ItemLabel>
		</Menu.Item>
	);
}

export function ActionModal( {
	action,
	items,
	closeModal,
}: {
	action: ModalActionItem;
	items: unknown[];
	closeModal?: () => void;
} ) {
	const label =
		typeof action.label === 'string' ? action.label : action.label( items );
	const modalHeader =
		typeof action.modalHeader === 'function'
			? action.modalHeader( items )
			: action.modalHeader;
	return (
		<Modal
			title={ modalHeader || label }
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

function ActionsDropdownMenuGroup( {
	actions,
	items,
	setActiveModalAction,
}: {
	actions: ActionItem[];
	items: unknown[];
	setActiveModalAction: ( action: ModalActionItem ) => void;
} ) {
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
