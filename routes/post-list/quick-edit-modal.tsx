import { __ } from '@wordpress/i18n';
import { useDispatch, useSelect } from '@wordpress/data';
import { store as coreDataStore } from '@wordpress/core-data';
import { DataForm } from '@wordpress/dataviews';
import type { Form } from '@wordpress/dataviews';
import {
	Button as WCButton,
	Modal,
	Popover as WCPopover,
} from '@wordpress/components';
import { createPortal, useEffect, useMemo, useState } from '@wordpress/element';
import { privateApis as editorPrivateApis } from '@wordpress/editor';
import { loadEditorAssets } from '@wordpress/lazy-editor';
import { inertValue } from '@wordpress/react-inert-value';
import { unlock } from '@wordpress/routes-lock-unlock';
import { Stack } from '@wordpress/ui';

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

interface QuickEditModalProps {
	postType: string;
	postId: string[];
	closeModal: () => void;
	/** Called once the edits are saved, before the modal closes. */
	onSave?: () => void;
	quickEditForm: Form | undefined;
}

/**
 * The state and actions behind quick edit, whatever container it shows in.
 *
 * Saving saves only the fields quick edit changed. The same post may be open
 * in the editor with unsaved changes of its own, and those stay unsaved.
 *
 * @param props               Component props, as `QuickEditModal` takes them.
 * @param props.postType      The post type of the posts to edit.
 * @param props.postId        The posts to edit; more than one is a bulk edit.
 * @param props.closeModal    Closes the container.
 * @param props.onSave        Called once the edits are saved.
 * @param props.quickEditForm The form to show.
 * @return What a quick edit container renders and calls.
 */
export function useQuickEdit( {
	postType,
	postId,
	closeModal,
	onSave: onSaved,
	quickEditForm,
}: QuickEditModalProps ) {
	const isBulk = postId.length > 1;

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
	const {
		editEntityRecord,
		__experimentalSaveSpecifiedEntityEdits: saveSpecifiedEntityEdits,
	} = useDispatch( coreDataStore );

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
		const changedKeys = Object.keys( localEdits );
		for ( const id of postId ) {
			editEntityRecord( 'postType', postType, id, localEdits );
		}

		if ( changedKeys.length ) {
			await Promise.allSettled(
				postId.map( ( id ) =>
					saveSpecifiedEntityEdits(
						'postType',
						postType,
						id,
						changedKeys
					)
				)
			);
		}
		onSaved?.();
		closeModal?.();
	};

	return {
		data: { ...record, ...localEdits },
		fields,
		form,
		isReady: hasFinishedResolution,
		onChange,
		onSave,
	};
}

export function QuickEditModal( props: QuickEditModalProps ) {
	const { postType, postId, closeModal } = props;
	const { data, fields, form, isReady, onChange, onSave } =
		useQuickEdit( props );
	const [ modalElement, setModalElement ] = useState< HTMLDivElement | null >(
		null
	);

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
				{ isReady && (
					<DataForm
						data={ data }
						fields={ fields }
						form={ form }
						onChange={ onChange }
					/>
				) }
			</div>
			<Stack
				direction="row"
				align="center"
				gap="sm"
				className="dataviews-action-modal__quick-edit-footer"
			>
				<WCButton
					__next40pxDefaultSize
					variant="secondary"
					onClick={ closeModal }
				>
					{ __( 'Cancel' ) }
				</WCButton>
				<WCButton
					__next40pxDefaultSize
					variant="primary"
					onClick={ onSave }
				>
					{ __( 'Done' ) }
				</WCButton>
			</Stack>
			{ modalElement &&
				// Keep popovers inside modal isolation but outside the clipped frame.
				createPortal( <WCPopover.Slot />, modalElement ) }
		</Modal>
	);
}
