import { __, sprintf } from '@wordpress/i18n';
import { useContext, useMemo, useState } from '@wordpress/element';
import { Button } from '@wordpress/components';
import { InputControl, Stack } from '@wordpress/ui';
import DataViewsContext from '../dataviews-context';
import type { Action, RenderModalProps } from '../../types';
import type { Reordering } from './use-reordering';

interface MoveItemModalProps< Item > extends RenderModalProps< Item > {
	moveItemToPosition: ( itemId: string, position: number ) => void;
}

/**
 * Form to move an item to an absolute position in the reordered list. It
 * signals the same `onMoveItem` operation as dragging or the keyboard, so
 * consumers update the data through one path.
 */
function MoveItemModal< Item >( {
	items,
	closeModal,
	moveItemToPosition,
}: MoveItemModalProps< Item > ) {
	const { data, getItemId } = useContext( DataViewsContext );
	const sourceItem = items[ 0 ];
	const sourceId =
		sourceItem === undefined ? undefined : getItemId( sourceItem );
	const sourceIndex =
		sourceId === undefined
			? -1
			: data.findIndex( ( item ) => getItemId( item ) === sourceId );
	const totalItems = data.length;
	const [ position, setPosition ] = useState(
		Math.max( sourceIndex + 1, 1 ).toString()
	);
	const parsedPosition = Number( position );
	const isValidPosition =
		sourceIndex >= 0 &&
		position.trim() !== '' &&
		Number.isInteger( parsedPosition ) &&
		parsedPosition >= 1 &&
		parsedPosition <= totalItems;

	const onSubmit = ( event: React.FormEvent< HTMLFormElement > ) => {
		event.preventDefault();
		if ( ! isValidPosition || sourceId === undefined ) {
			return;
		}
		moveItemToPosition( sourceId, parsedPosition );
		closeModal?.();
	};

	return (
		<form className="dataviews-reorder-move-form" onSubmit={ onSubmit }>
			<Stack direction="column" gap="lg">
				<InputControl
					label={ __( 'Position' ) }
					description={ sprintf(
						/* translators: %d: The total number of items in the list. */
						__( 'Enter a position between 1 and %d.' ),
						totalItems
					) }
					type="number"
					min={ 1 }
					max={ totalItems }
					value={ position }
					onValueChange={ ( value ) =>
						setPosition( value === null ? '' : String( value ) )
					}
				/>
				<Stack direction="row" gap="sm" justify="right">
					<Button
						__next40pxDefaultSize
						variant="tertiary"
						onClick={ closeModal }
					>
						{ __( 'Cancel' ) }
					</Button>
					<Button
						__next40pxDefaultSize
						variant="primary"
						type="submit"
						disabled={ ! isValidPosition }
						accessibleWhenDisabled
					>
						{ __( 'Move' ) }
					</Button>
				</Stack>
			</Stack>
		</form>
	);
}

/**
 * Returns the built-in Move action when reordering is enabled, or null.
 * The action opens a modal with a Position field.
 *
 * @param reordering The reordering state returned by `useReordering`.
 * @return The Move action, or null when reordering is not available.
 */
export function useMoveAction< Item >(
	reordering: Reordering
): Action< Item > | null {
	const { fields, view } = useContext( DataViewsContext );
	const titleField = fields.find( ( field ) => field.id === view.titleField );
	const { enabled, moveItemToPosition } = reordering;

	return useMemo( () => {
		if ( ! enabled ) {
			return null;
		}
		const getItemTitle = ( item: Item ) => {
			if ( ! titleField || item === undefined ) {
				return undefined;
			}
			const title = titleField.getValueFormatted( {
				item,
				field: titleField,
			} );
			return title ? String( title ) : undefined;
		};
		return {
			id: 'dataviews-move-item',
			label: __( 'Move' ),
			modalHeader: ( items ) => {
				const title = getItemTitle( items[ 0 ] );
				return title
					? sprintf(
							/* translators: %s: The title of the item being moved. */
							__( 'Move “%s”' ),
							title
						)
					: __( 'Move item' );
			},
			modalFocusOnMount: 'firstContentElement',
			RenderModal: ( { items, closeModal } ) => (
				<MoveItemModal
					items={ items }
					closeModal={ closeModal }
					moveItemToPosition={ moveItemToPosition }
				/>
			),
		} satisfies Action< Item >;
	}, [ enabled, titleField, moveItemToPosition ] );
}
