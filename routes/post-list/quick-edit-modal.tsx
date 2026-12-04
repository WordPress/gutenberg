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
import {
	createPortal,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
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
 * so this does not rely on the rejection being an `Error`. A rejected field
 * gives its reason in `data.params`, while the message only names the field.
 *
 * @param reason The rejection reason of a save.
 * @return The message, if there is one.
 */
function getErrorMessage( reason: unknown ): string | undefined {
	const { message, data } =
		( reason as {
			message?: unknown;
			data?: { params?: unknown };
		} | null ) ?? {};
	const params = data?.params;
	const fieldReasons =
		params && typeof params === 'object' && ! Array.isArray( params )
			? Object.values( params ).filter(
					( value ): value is string =>
						typeof value === 'string' && !! value
				)
			: [];
	if ( fieldReasons.length > 0 ) {
		return fieldReasons.join( ' ' );
	}
	return typeof message === 'string' && message ? message : undefined;
}

/**
 * Checks whether a field's value is unchanged. A control can return a new
 * array with the same items, such as after adding and removing a token.
 *
 * @param a A value.
 * @param b Another value.
 * @return Whether the values are the same.
 */
function isSameValue( a: unknown, b: unknown ): boolean {
	// A cleared control gives `undefined`, which means the same as `null`.
	if ( a === undefined || a === null ) {
		return b === undefined || b === null;
	}
	if ( Array.isArray( a ) && Array.isArray( b ) ) {
		return (
			a.length === b.length &&
			a.every( ( item, index ) => item === b[ index ] )
		);
	}
	return a === b;
}

interface SaveError {
	/** Counts the failed saves, so each failure's notice is announced. */
	attempt: number;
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
	const [ isConfirmingDiscard, setIsConfirmingDiscard ] = useState( false );
	const [ localEdits, setLocalEdits ] = useState< Record< string, any > >(
		{}
	);
	const { record, hasFinishedResolution } = useSelect(
		( select ) => {
			const store = select( coreDataStore );
			const { getRawEntityRecord } = store;

			if ( isBulk ) {
				return {
					record: null,
					hasFinishedResolution: true,
				};
			}

			const args = [ 'postType', postType, postId[ 0 ] ] as const;

			return {
				// Show the saved values, which the changes are compared with.
				// Unsaved edits from elsewhere aren't part of Quick Edit.
				record: getRawEntityRecord( ...args ),
				hasFinishedResolution: ( store as any ).hasFinishedResolution(
					'getRawEntityRecord',
					args
				),
			};
		},
		[ postType, postId, isBulk ]
	);
	const { saveEntityRecord } = useDispatch( coreDataStore );
	const { createSuccessNotice, createErrorNotice } =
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

	// The changes each item has saved, so a retry sends each item only the
	// changes it still needs.
	const savedEditsRef = useRef< Record< string, Record< string, unknown > > >(
		{}
	);
	// A save that ends after the modal closed only reports its result. The
	// list gives each selection its own modal, so this covers a new selection
	// too.
	const isMountedRef = useRef( false );
	useEffect( () => {
		isMountedRef.current = true;
		return () => {
			isMountedRef.current = false;
		};
	}, [] );

	// Keep the draft out of the shared entity edits: saving those would also
	// save changes made elsewhere, and a failed save would leave the draft
	// behind after Cancel. Send each item only the fields that differ from
	// what it has saved.
	const getPendingEdits = () => {
		const { getRawEntityRecord } = registry.select( coreDataStore );
		return postId.flatMap( ( id ) => {
			const persisted = getRawEntityRecord(
				'postType',
				postType,
				id
			) as unknown as Record< string, unknown > | undefined;
			const saved = savedEditsRef.current[ id ] ?? {};
			const edits = Object.fromEntries(
				Object.entries( localEdits ).filter(
					( [ key, value ] ) =>
						! (
							Object.hasOwn( saved, key ) &&
							isSameValue( value, saved[ key ] )
						) && ! isSameValue( value, persisted?.[ key ] )
				)
			);
			return Object.keys( edits ).length ? [ { id, edits } ] : [];
		} );
	};

	// Escape asks before discarding changes. Cancel discards them, as
	// choosing it is the decision.
	const requestClose = () => {
		if ( getPendingEdits().length > 0 ) {
			setIsConfirmingDiscard( true );
		} else {
			closeModal();
		}
	};

	// The fields can be scrolled past the notice, so show each new failure.
	const scrollIntoView = useCallback( ( node: HTMLDivElement | null ) => {
		node?.scrollIntoView( { block: 'nearest' } );
	}, [] );

	const onSave = async () => {
		const pending = getPendingEdits();
		if ( pending.length === 0 ) {
			closeModal();
			return;
		}

		setIsSaving( true );
		const results = await Promise.allSettled(
			pending.map( ( { id, edits } ) =>
				saveEntityRecord(
					'postType',
					postType,
					{
						id,
						// JSON drops `undefined`, so send a cleared field as
						// `null`.
						...Object.fromEntries(
							Object.entries( edits ).map( ( [ key, value ] ) => [
								key,
								value === undefined ? null : value,
							] )
						),
					},
					{ throwOnError: true }
				)
			)
		);
		setIsSaving( false );

		const failures: Array< { id: string; reason?: string } > = [];
		pending.forEach( ( { id, edits }, index ) => {
			const result = results[ index ];
			if ( result.status === 'fulfilled' ) {
				savedEditsRef.current[ id ] = {
					...savedEditsRef.current[ id ],
					...edits,
				};
			} else {
				failures.push( {
					id,
					reason: getErrorMessage( result.reason ),
				} );
			}
		} );
		const savedCount = pending.length - failures.length;
		if ( savedCount > 0 ) {
			onSaved?.();
		}
		const savedMessage = sprintf(
			/* translators: %d: The number of items. */
			_n(
				'Changes saved to %d item.',
				'Changes saved to %d items.',
				savedCount
			),
			savedCount
		);
		const isCurrent = isMountedRef.current;

		if ( failures.length === 0 ) {
			createSuccessNotice(
				savedCount === 1 ? __( 'Changes saved.' ) : savedMessage,
				{ type: 'snackbar' }
			);
			if ( isCurrent ) {
				closeModal();
			}
			return;
		}

		let summary: string = failures[ 0 ].reason
			? sprintf(
					/* translators: %s: The error message. */
					__( "Changes couldn't be saved: %s" ),
					failures[ 0 ].reason
				)
			: __( "Changes couldn't be saved. Try again." );
		let items: string[] = [];
		if ( isBulk ) {
			// Name pages as the list does, with its title field.
			const { getEntityRecord } = registry.select( coreDataStore );
			const titleField = fields?.find(
				( field: { id: string } ) => field.id === 'title'
			);
			summary = [
				savedCount > 0 && savedMessage,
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
				const title = String(
					titleField?.getValue?.( {
						item: getEntityRecord( 'postType', postType, id ) ?? {},
					} ) || __( '(no title)' )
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

		if ( ! isCurrent ) {
			// The modal that holds the changes is gone, so report the failure
			// where the user can still see it.
			createErrorNotice( [ summary, ...items ].join( ' ' ), {
				type: 'snackbar',
				explicitDismiss: true,
			} );
			return;
		}

		// Keep the modal open with the changes, so the user can try again.
		setSaveError( ( previous ) => ( {
			attempt: ( previous?.attempt ?? 0 ) + 1,
			summary,
			items,
		} ) );
	};

	return (
		<Modal
			ref={ setModalElement }
			size="small"
			overlayClassName="dataviews-action-modal__quick-edit"
			__experimentalHideHeader
			title={ isBulk ? __( 'Bulk edit' ) : __( 'Quick edit' ) }
			onRequestClose={ requestClose }
			// The modal holds a draft, so it closes only through its buttons
			// and Escape, and not at all while saving.
			shouldCloseOnClickOutside={ false }
			shouldCloseOnEsc={ false }
			// Handle Escape here: `Modal` plays its exit animation before it
			// asks to close, so Done could start a save in the meantime, and
			// the modal may stay open to ask first.
			onKeyDown={ ( event ) => {
				if (
					event.key !== 'Escape' ||
					event.defaultPrevented ||
					event.nativeEvent.isComposing
				) {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
				if ( ! isSaving ) {
					requestClose();
				}
			} }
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
							ref={ scrollIntoView }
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
					onClick={ closeModal }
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
			{ isConfirmingDiscard && (
				<Modal
					title={ __( 'Discard unsaved changes?' ) }
					role="alertdialog"
					size="small"
					onRequestClose={ () => setIsConfirmingDiscard( false ) }
					// Focus "Keep editing", the safe choice.
					focusOnMount="firstContentElement"
				>
					<HStack justify="flex-end">
						<Button
							__next40pxDefaultSize
							variant="tertiary"
							onClick={ () => setIsConfirmingDiscard( false ) }
						>
							{ __( 'Keep editing' ) }
						</Button>
						<Button
							__next40pxDefaultSize
							variant="primary"
							isDestructive
							onClick={ closeModal }
						>
							{ __( 'Discard changes' ) }
						</Button>
					</HStack>
				</Modal>
			) }
			{ modalElement &&
				// Keep popovers inside modal isolation but outside the clipped frame.
				createPortal( <WCPopover.Slot />, modalElement ) }
		</Modal>
	);
}
