import { __, _n, sprintf } from '@wordpress/i18n';
import { useDispatch, useSelect } from '@wordpress/data';
import { store as coreDataStore } from '@wordpress/core-data';
import type { Post } from '@wordpress/core-data';
import { DataForm } from '@wordpress/dataviews';
import type { Form } from '@wordpress/dataviews';
import {
	Button,
	Modal,
	Popover as WCPopover,
	__experimentalHStack as HStack,
} from '@wordpress/components';
import { createPortal, useEffect, useMemo, useState } from '@wordpress/element';
import { privateApis as editorPrivateApis } from '@wordpress/editor';
import { store as noticesStore } from '@wordpress/notices';
import { unlock } from '../../lock-unlock';

const { usePostFields, PostCardPanel } = unlock( editorPrivateApis );

const fieldsWithBulkEditSupport = [ 'status', 'date', 'author', 'discussion' ];

/**
 * Reads the message of a failed save. A REST error arrives as a plain object,
 * so this does not rely on the rejection being an `Error`.
 *
 * @param reason The rejection reason of a save.
 * @return The message, if there is one.
 */
function getErrorMessage( reason: unknown ): string | undefined {
	const message = ( reason as { message?: unknown } | null )?.message;
	return typeof message === 'string' && message ? message : undefined;
}

interface QuickEditModalProps {
	postType: string;
	postId: string[];
	closeModal: () => void;
	/** Called once the edits are saved, before the modal closes. */
	onSave?: () => void;
	quickEditForm: Form | undefined;
}

export function QuickEditModal( {
	postType,
	postId,
	closeModal,
	onSave: onSaved,
	quickEditForm,
}: QuickEditModalProps ) {
	const isBulk = postId.length > 1;

	const [ modalElement, setModalElement ] = useState< HTMLDivElement | null >(
		null
	);
	const [ localEdits, setLocalEdits ] = useState< Partial< Post > >( {} );
	const { record, hasFinishedResolution } = useSelect(
		( select ) => {
			const {
				getEditedEntityRecord,
				hasFinishedResolution: hasFinished,
			} = select( coreDataStore );

			if ( isBulk ) {
				return {
					record: null,
					hasFinishedResolution: true,
				};
			}

			const args: [ string, string, string ] = [
				'postType',
				postType,
				postId[ 0 ],
			];

			return {
				record: getEditedEntityRecord( ...args ),
				hasFinishedResolution: hasFinished(
					'getEditedEntityRecord',
					args
				),
			};
		},
		[ postType, postId, isBulk ]
	);
	const { editEntityRecord, saveEditedEntityRecord } =
		useDispatch( coreDataStore );
	const { createSuccessNotice, createErrorNotice } =
		useDispatch( noticesStore );

	const fields = usePostFields( { postType } );

	const form = useMemo( (): Form => {
		if ( ! quickEditForm ) {
			return { layout: { type: 'panel' }, fields: [] };
		}
		if ( ! isBulk ) {
			return quickEditForm;
		}
		return {
			...quickEditForm,
			fields: ( quickEditForm.fields ?? [] ).filter( ( field ) =>
				fieldsWithBulkEditSupport.includes(
					typeof field === 'string' ? field : field.id
				)
			),
		};
	}, [ isBulk, quickEditForm ] );

	const onChange = ( edits: Record< string, any > ) => {
		setLocalEdits( ( prev ) => ( { ...prev, ...edits } ) );
	};
	useEffect( () => {
		setLocalEdits( {} );
	}, [ postId ] );

	const onSave = async () => {
		for ( const id of postId ) {
			editEntityRecord( 'postType', postType, id, localEdits );
		}

		const results = await Promise.allSettled(
			postId.map( ( id ) =>
				saveEditedEntityRecord( 'postType', postType, id, {
					throwOnError: true,
				} )
			)
		);
		const failures = results.filter(
			( result ): result is PromiseRejectedResult =>
				result.status === 'rejected'
		);
		// A save resolves without a record when the item had nothing to save.
		const savedCount = results.filter(
			( result ) =>
				result.status === 'fulfilled' && result.value !== undefined
		).length;
		const attemptedCount = savedCount + failures.length;

		if ( attemptedCount > 0 && failures.length === 0 ) {
			createSuccessNotice(
				attemptedCount === 1
					? __( 'Changes saved.' )
					: sprintf(
							/* translators: %d: The number of items. */
							_n(
								'Changes saved to %d item.',
								'Changes saved to %d items.',
								attemptedCount
							),
							attemptedCount
						),
				{ type: 'snackbar' }
			);
		} else if ( failures.length > 0 ) {
			let errorMessage;
			if ( attemptedCount === 1 ) {
				const reason = getErrorMessage( failures[ 0 ].reason );
				errorMessage = reason
					? sprintf(
							/* translators: %s: The error message. */
							__( "Changes couldn't be saved: %s" ),
							reason
						)
					: __( "Changes couldn't be saved. Try again." );
			} else {
				errorMessage = sprintf(
					/* translators: 1: The number of items that failed to save. 2: The number of items. */
					_n(
						"Changes couldn't be saved to %1$d of %2$d item.",
						"Changes couldn't be saved to %1$d of %2$d items.",
						attemptedCount
					),
					failures.length,
					attemptedCount
				);
			}
			// Keep the notice until it is dismissed, so it can be read.
			createErrorNotice( errorMessage, {
				type: 'snackbar',
				explicitDismiss: true,
			} );
		}
		onSaved?.();
		closeModal?.();
	};

	return (
		<Modal
			ref={ setModalElement }
			size="small"
			overlayClassName="dataviews-action-modal__quick-edit"
			__experimentalHideHeader
			onRequestClose={ closeModal }
			focusOnMount="firstElement"
		>
			<div className="dataviews-action-modal__quick-edit-header">
				<PostCardPanel
					postType={ postType }
					postId={ postId }
					hideActions
				/>
			</div>
			<div className="dataviews-action-modal__quick-edit-content">
				{ hasFinishedResolution && (
					<DataForm
						data={ { ...record, ...localEdits } }
						fields={ fields }
						form={ form }
						onChange={ onChange }
					/>
				) }
			</div>
			<HStack className="dataviews-action-modal__quick-edit-footer">
				<Button
					__next40pxDefaultSize
					variant="secondary"
					onClick={ closeModal }
				>
					{ __( 'Cancel' ) }
				</Button>
				<Button
					__next40pxDefaultSize
					variant="primary"
					onClick={ onSave }
				>
					{ __( 'Done' ) }
				</Button>
			</HStack>
			{ modalElement &&
				// Keep popovers inside modal isolation but outside the clipped frame.
				createPortal( <WCPopover.Slot />, modalElement ) }
		</Modal>
	);
}
