import { __, _n, sprintf } from '@wordpress/i18n';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { store as coreDataStore } from '@wordpress/core-data';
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
import { Notice } from '@wordpress/ui';
import { loadEditorAssets } from '@wordpress/lazy-editor';
import { inertValue } from '@wordpress/react-inert-value';
import { unlock } from '@wordpress/routes-lock-unlock';

const { usePostFields, PostCardPanel } = unlock( editorPrivateApis );

/*
 * The featured image field opens the WordPress media modal, which needs the
 * media assets (`wp.media` and friends) that the editor canvas loads but this
 * screen never does — without them, opening the field crashes the route.
 * Wrap the field's edit component so the shared editor assets are loaded
 * first.
 *
 * This is a stopgap owned by the route because the route is what knows the
 * screen is asset-less. Ultimately a field should be able to declare this
 * kind of asset dependency itself so every DataForm consumer gets it for
 * free; once that exists, remove this wrapper.
 */
function withEditorAssets( FieldEdit: any ) {
	return function EditWithEditorAssets( props: any ) {
		const [ isReady, setIsReady ] = useState(
			() => !! ( window as any ).wp?.media
		);
		useEffect( () => {
			if ( ! isReady ) {
				loadEditorAssets().then( () => setIsReady( true ) );
			}
		}, [ isReady ] );

		// Render the field right away — only opening the modal needs the
		// assets — and keep it inert until they have loaded.
		return (
			<div
				aria-busy={ ! isReady || undefined }
				style={ ! isReady ? { opacity: 0.6 } : undefined }
				inert={ inertValue( ! isReady ) }
			>
				<FieldEdit { ...props } />
			</div>
		);
	};
}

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

/**
 * Reads the title of an item for a message.
 *
 * @param record The item.
 * @return The title, or a placeholder when it has none.
 */
function getTitle( record: unknown ): string {
	const title = ( record as { title?: unknown } | undefined )?.title;
	const text =
		typeof title === 'string'
			? title
			: ( title as { raw?: unknown } | undefined )?.raw;
	return typeof text === 'string' && text ? text : __( '(no title)' );
}

interface SaveError {
	/** Counts the failed saves, so each failure's notice is announced. */
	attempt: number;
	/** The items whose changes are still unsaved. */
	failedIds: string[];
	summary: string;
	items: string[];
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
	const [ isSaving, setIsSaving ] = useState( false );
	const [ saveError, setSaveError ] = useState< SaveError | null >( null );
	const [ localEdits, setLocalEdits ] = useState< Record< string, any > >(
		{}
	);
	const { record, hasFinishedResolution } = useSelect(
		( select ) => {
			const store = select( coreDataStore );
			const { getEditedEntityRecord } = store;

			if ( isBulk ) {
				return {
					record: null,
					hasFinishedResolution: true,
				};
			}

			const args = [ 'postType', postType, postId[ 0 ] ] as const;

			return {
				record: getEditedEntityRecord( ...args ),
				hasFinishedResolution: ( store as any ).hasFinishedResolution(
					'getEditedEntityRecord',
					args
				),
			};
		},
		[ postType, postId, isBulk ]
	);
	const { editEntityRecord, saveEditedEntityRecord } =
		useDispatch( coreDataStore );
	const { createSuccessNotice } = useDispatch( noticesStore );
	const registry = useRegistry();

	const _fields = usePostFields( { postType } );
	const fields = useMemo(
		() =>
			_fields?.map( ( field: any ) => {
				if ( field.id === 'featured_media' && field.Edit ) {
					return {
						...field,
						Edit: withEditorAssets( field.Edit ),
					};
				}

				return field;
			} ),
		[ _fields ]
	);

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
	// Reset when the selection changes. Compare its items, as the list can
	// pass the same selection as a new array, such as after a save.
	const selectionKey = postId.join( ',' );
	useEffect( () => {
		setLocalEdits( {} );
		setSaveError( null );
	}, [ selectionKey ] );

	const onSave = async () => {
		setIsSaving( true );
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
		setIsSaving( false );

		// A save resolves without a record when the item had nothing to save.
		const savedCount = results.filter(
			( result ) =>
				result.status === 'fulfilled' && result.value !== undefined
		).length;
		if ( savedCount > 0 ) {
			onSaved?.();
		}
		const failures = postId.flatMap( ( id, index ) => {
			const result = results[ index ];
			return result.status === 'rejected'
				? [ { id, reason: getErrorMessage( result.reason ) } ]
				: [];
		} );

		if ( failures.length === 0 ) {
			if ( savedCount > 0 ) {
				createSuccessNotice(
					savedCount === 1
						? __( 'Changes saved.' )
						: sprintf(
								/* translators: %d: The number of items. */
								_n(
									'Changes saved to %d item.',
									'Changes saved to %d items.',
									savedCount
								),
								savedCount
							),
					{ type: 'snackbar' }
				);
			}
			closeModal();
			return;
		}

		// Keep the modal open with the edits, so the user can try again. Done
		// then saves only the items that failed, as the others have no edits.
		let summary;
		let items: string[] = [];
		if ( ! isBulk ) {
			summary = failures[ 0 ].reason
				? sprintf(
						/* translators: %s: The error message. */
						__( "Changes couldn't be saved: %s" ),
						failures[ 0 ].reason
					)
				: __( "Changes couldn't be saved. Try again." );
		} else {
			const { getEditedEntityRecord } = registry.select( coreDataStore );
			summary = [
				savedCount > 0 &&
					sprintf(
						/* translators: %d: The number of items. */
						_n(
							'Changes saved to %d item.',
							'Changes saved to %d items.',
							savedCount
						),
						savedCount
					),
				sprintf(
					/* translators: %d: The number of items. */
					_n(
						"Changes couldn't be saved to %d item:",
						"Changes couldn't be saved to %d items:",
						failures.length
					),
					failures.length
				),
			]
				.filter( Boolean )
				.join( ' ' );
			items = failures.map( ( { id, reason } ) => {
				const title = getTitle(
					getEditedEntityRecord( 'postType', postType, id )
				);
				return reason
					? sprintf(
							/* translators: 1: The title of the item. 2: The error message. */
							__( '%1$s: %2$s' ),
							title,
							reason
						)
					: title;
			} );
		}
		setSaveError( ( previous ) => ( {
			attempt: ( previous?.attempt ?? 0 ) + 1,
			failedIds: failures.map( ( { id } ) => id ),
			summary,
			items,
		} ) );
	};

	const onCancel = () => {
		// A failed save left its edits on the items. Discard them, as Cancel
		// discards the rest of the changes.
		if ( saveError ) {
			const { getRawEntityRecord } = registry.select( coreDataStore );
			for ( const id of saveError.failedIds ) {
				const persisted = getRawEntityRecord(
					'postType',
					postType,
					id
				) as unknown as Record< string, unknown > | undefined;
				editEntityRecord(
					'postType',
					postType,
					id,
					Object.fromEntries(
						Object.keys( localEdits ).map( ( key ) => [
							key,
							persisted?.[ key ],
						] )
					)
				);
			}
		}
		closeModal();
	};

	return (
		<Modal
			ref={ setModalElement }
			size="small"
			overlayClassName="dataviews-action-modal__quick-edit"
			__experimentalHideHeader
			// Don't close while saving: the save closes the modal when it
			// succeeds.
			onRequestClose={ isSaving ? () => {} : onCancel }
			focusOnMount="firstElement"
		>
			<div className="dataviews-action-modal__quick-edit-header">
				<PostCardPanel
					postType={ postType }
					postId={ postId }
					hideActions
				/>
			</div>
			<div
				className="dataviews-action-modal__quick-edit-content"
				// Changes made while saving would not be saved.
				inert={ inertValue( isSaving ) }
			>
				<Notice.List>
					{ saveError && (
						<Notice.Root
							key={ saveError.attempt }
							intent="error"
							className="dataviews-action-modal__quick-edit-notice"
						>
							<Notice.Description render={ <div /> }>
								{ saveError.summary }
								{ saveError.items.length > 0 && (
									<ul>
										{ saveError.items.map(
											( item, index ) => (
												<li key={ index }>{ item }</li>
											)
										) }
									</ul>
								) }
							</Notice.Description>
						</Notice.Root>
					) }
				</Notice.List>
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
					onClick={ onCancel }
					disabled={ isSaving }
					accessibleWhenDisabled
				>
					{ __( 'Cancel' ) }
				</Button>
				<Button
					__next40pxDefaultSize
					variant="primary"
					onClick={ onSave }
					isBusy={ isSaving }
					disabled={ isSaving }
					accessibleWhenDisabled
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
