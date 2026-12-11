import { __ } from '@wordpress/i18n';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { store as coreDataStore } from '@wordpress/core-data';
import type { Post } from '@wordpress/core-data';
import { DataForm } from '@wordpress/dataviews';
import type { Field, Form } from '@wordpress/dataviews';
import {
	Button as WCButton,
	Modal,
	Popover as WCPopover,
} from '@wordpress/components';
import {
	createPortal,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { privateApis as editorPrivateApis } from '@wordpress/editor';
import { Stack } from '@wordpress/ui';
import { unlock } from '../../lock-unlock';
import { withPickedValue, getEditsFromPickedValues } from './picked-values';
import type { PickedValues } from './picked-values';

const { usePostFields, PostCardPanel } = unlock( editorPrivateApis );

const fieldsWithBulkEditSupport = [ 'status', 'date', 'author', 'discussion' ];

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
	const registry = useRegistry();
	const pickedValues = useRef< PickedValues >( new Map() );

	const _fields = usePostFields( { postType } );
	const fields = useMemo(
		() =>
			( isBulk
				? _fields?.filter( ( field: Field< Post > ) =>
						fieldsWithBulkEditSupport.includes( field.id )
					)
				: _fields
			)?.map( ( field: Field< Post > ) =>
				withPickedValue( field, pickedValues.current )
			),
		[ _fields, isBulk ]
	);

	const onChange = ( edits: Record< string, any > ) => {
		setLocalEdits( ( prev ) => ( { ...prev, ...edits } ) );
	};
	useEffect( () => {
		setLocalEdits( {} );
		pickedValues.current.clear();
	}, [ postId ] );

	const getEditsFor = async ( id: string ) => {
		const post = await registry
			.resolveSelect( coreDataStore )
			.getEditedEntityRecord( 'postType', postType, id )
			// Without the post there's nothing to replay the picks against,
			// and its save reports the error.
			.catch( () => undefined );
		if ( ! post ) {
			return localEdits;
		}
		return getEditsFromPickedValues( pickedValues.current, post );
	};

	const onSave = async () => {
		// Compute every post's edits individually, then apply them.
		const edits = await Promise.all( postId.map( getEditsFor ) );
		postId.forEach( ( id, index ) => {
			editEntityRecord( 'postType', postType, id, edits[ index ] );
		} );

		await Promise.allSettled(
			postId.map( ( id ) =>
				saveEditedEntityRecord( 'postType', postType, id )
			)
		);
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
				{ hasFinishedResolution && quickEditForm && (
					<DataForm
						data={ { ...record, ...localEdits } }
						fields={ fields }
						form={ quickEditForm }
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
