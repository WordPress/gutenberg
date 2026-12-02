import { __ } from '@wordpress/i18n';
import { DataForm } from '@wordpress/dataviews';
import { Popover as WCPopover } from '@wordpress/components';
import { createPortal, useState } from '@wordpress/element';
import { privateApis as editorPrivateApis } from '@wordpress/editor';
import {
	// The management drawer is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Button,
	// eslint-disable-next-line @wordpress/use-recommended-components
	Dialog,
} from '@wordpress/ui';
import { unlock } from '@wordpress/routes-lock-unlock';
import { useQuickEdit } from './quick-edit-modal';

const { PostCardPanel } = unlock( editorPrivateApis );

/**
 * Quick edit as a dialog, for showing over the management drawer.
 *
 * @param props               Component props.
 * @param props.postType      The post type of the posts to edit.
 * @param props.postId        The posts to edit; more than one is a bulk edit.
 * @param props.closeModal    Closes the dialog.
 * @param props.onSave        Called once the edits are saved.
 * @param props.quickEditForm The form to show.
 */
export function QuickEditDialog(
	props: Parameters< typeof useQuickEdit >[ 0 ]
) {
	const { postType, postId, closeModal } = props;
	const { data, fields, form, isReady, onChange, onSave } =
		useQuickEdit( props );
	const [ popupElement, setPopupElement ] = useState< HTMLElement | null >(
		null
	);

	return (
		<Dialog.Root open onOpenChange={ ( open ) => ! open && closeModal() }>
			<Dialog.Popup ref={ setPopupElement } size="medium">
				<Dialog.Header>
					<Dialog.Title>
						{ postId.length > 1
							? __( 'Bulk edit' )
							: __( 'Quick edit' ) }
					</Dialog.Title>
					<Dialog.CloseIconButton />
				</Dialog.Header>
				<Dialog.Content>
					<PostCardPanel
						postType={ postType }
						postId={ postId }
						hideActions
					/>
					{ isReady && (
						<DataForm
							data={ data }
							fields={ fields }
							form={ form }
							onChange={ onChange }
						/>
					) }
				</Dialog.Content>
				<Dialog.Footer>
					<Button variant="outline" onClick={ closeModal }>
						{ __( 'Cancel' ) }
					</Button>
					<Button onClick={ onSave }>{ __( 'Done' ) }</Button>
				</Dialog.Footer>
				{ popupElement &&
					// Keep `@wordpress/components` popovers, such as the date
					// picker, inside the dialog, so they stack above it and
					// pressing them doesn't count as pressing outside.
					createPortal( <WCPopover.Slot />, popupElement ) }
			</Dialog.Popup>
		</Dialog.Root>
	);
}
