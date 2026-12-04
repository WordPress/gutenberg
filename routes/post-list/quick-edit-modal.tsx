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

// Numbers each save, so every Quick Edit notice gets a new ID.
let saveCount = 0;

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
	const [ isSaving, setIsSaving ] = useState( false );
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
	const { createSuccessNotice, createErrorNotice, removeNotices } =
		useDispatch( noticesStore );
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
	useEffect( () => {
		setLocalEdits( {} );
	}, [ postId ] );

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

		if ( attemptedCount > 0 ) {
			// Keep one notice per Quick Edit target, so a successful retry
			// replaces an earlier error. The target is the whole selection, so
			// an error from another selection stays until it is dismissed.
			// Each save gets a new ID, so its notice is shown and announced
			// even when the text repeats.
			const noticeIdPrefix = `quick-edit-save:${ postType }:${ [
				...postId,
			]
				.sort()
				.join( ',' ) }:`;
			removeNotices(
				registry
					.select( noticesStore )
					.getNotices()
					.map( ( notice ) => notice.id )
					.filter( ( id ) => id.startsWith( noticeIdPrefix ) )
			);
			const noticeId = noticeIdPrefix + ++saveCount;

			if ( failures.length === 0 ) {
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
					{ type: 'snackbar', id: noticeId }
				);
			} else {
				// Give the reason only when every failure shares it.
				const reasons = new Set(
					failures.map( ( failure ) =>
						getErrorMessage( failure.reason )
					)
				);
				const [ reason ] = reasons.size === 1 ? reasons : [];
				let errorMessage;
				if ( attemptedCount === 1 ) {
					errorMessage = reason
						? sprintf(
								/* translators: %s: The error message. */
								__( "Changes couldn't be saved: %s" ),
								reason
							)
						: __( "Changes couldn't be saved. Try again." );
				} else if ( reason ) {
					errorMessage = sprintf(
						/* translators: 1: The number of items that failed to save. 2: The number of items. 3: The error message. */
						_n(
							"Changes couldn't be saved to %1$d of %2$d item: %3$s",
							"Changes couldn't be saved to %1$d of %2$d items: %3$s",
							attemptedCount
						),
						failures.length,
						attemptedCount,
						reason
					);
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
				// The snackbar list shows only the newest few notices, so an
				// older error waits off screen until a newer one is dismissed.
				createErrorNotice( errorMessage, {
					type: 'snackbar',
					id: noticeId,
					explicitDismiss: true,
				} );
			}
		}
		setIsSaving( false );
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
