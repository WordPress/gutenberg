import { __ } from '@wordpress/i18n';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { store as coreDataStore } from '@wordpress/core-data';
import { DataForm } from '@wordpress/dataviews';
import type { Form } from '@wordpress/dataviews';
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

type FieldSetValue = ( args: {
	item: any;
	value: any;
} ) => Record< string, any >;

type FieldGetValue = ( args: { item: any } ) => any;

/**
 * The latest value each field of a bulk edit form passed to its `setValue`
 * (e.g. `'private'` for the status), as opposed to the edits that `setValue`
 * returned for it. Each entry also keeps that `setValue`.
 *
 * Why keep them: `setValue` turns a picked value into edits, and for some
 * fields those edits depend on the post (the status drops the date of a
 * scheduled post and the password of a private one). A bulk edit shows no
 * single post, so the edits the form computes can't be right for every post.
 * On save, each pick is run through its `setValue` again against each post.
 *
 * Keyed by field id, so a field has one entry: its latest pick. Entries are
 * ordered from the field picked first to the one picked last, because a later
 * pick can override an earlier one (a date picked after the status replaces
 * the date the status dropped). Picking a field again moves it to the end.
 */
type PickedValues = Map< string, { value: unknown; setValue: FieldSetValue } >;

/*
 * DataForm's default `setValue`, for a field without its own: the value under
 * the field id, nested for a dotted id.
 */
const setValueFromId =
	( id: string ) =>
	( { value }: { value: any } ) => {
		const path = id.split( '.' );
		const result: any = {};
		let current = result;

		for ( const segment of path.slice( 0, -1 ) ) {
			current[ segment ] = {};
			current = current[ segment ];
		}

		current[ path.at( -1 )! ] = value;
		return result;
	};

/*
 * DataForm's default `getValue`, for a field without its own: the value under
 * the field id, read through a dotted id, or `undefined` if any segment is
 * missing.
 */
const getValueFromId =
	( id: string ): FieldGetValue =>
	( { item } ) => {
		let value = item;
		for ( const segment of id.split( '.' ) ) {
			if (
				value === null ||
				value === undefined ||
				! Object.prototype.hasOwnProperty.call( value, segment )
			) {
				return undefined;
			}
			value = value[ segment ];
		}
		return value;
	};

/*
 * A bulk edit shows no post, so each field picks its value against the form's
 * own edits, and a field whose `setValue` depends on the post can't apply what
 * the value means for each one (the status field drops the date in the future
 * of a scheduled post and the password of a private one). Note every value
 * the form picks, so the save can run its field's `setValue` again against
 * each post.
 *
 * A call that passes the value the item already has isn't a pick, so it isn't
 * noted. DataForm's validation makes such calls: it runs `setValue` with the
 * field's current value to build the item a custom validator checks.
 */
function withPickedValue<
	F extends {
		id: string;
		setValue?: FieldSetValue;
		getValue?: FieldGetValue;
	},
>( field: F, pickedValues: PickedValues ): F {
	const setValue = field.setValue ?? setValueFromId( field.id );
	const getValue = field.getValue ?? getValueFromId( field.id );
	return {
		...field,
		setValue: ( args: { item: any; value: any } ) => {
			if ( ! Object.is( args.value, getValue( { item: args.item } ) ) ) {
				// A field picked again moves last, so the picks replay in the
				// order they were last made.
				pickedValues.delete( field.id );
				pickedValues.set( field.id, { value: args.value, setValue } );
			}
			return setValue( args );
		},
	};
}

/*
 * The edits a bulk edit makes to one post: the values picked in the form, in
 * order, each turned into edits by its field against the post as the earlier
 * picks leave it, as if the post had been edited alone.
 */
function replayPickedValues(
	pickedValues: PickedValues,
	post: Record< string, any >
) {
	let edits: Record< string, any > = {};
	for ( const { value, setValue } of pickedValues.values() ) {
		edits = {
			...edits,
			...setValue( { item: { ...post, ...edits }, value } ),
		};
	}
	return edits;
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
	const registry = useRegistry();
	const pickedValues = useRef< PickedValues >( new Map() );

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

	// In a bulk edit, note the values the form picks: see `withPickedValue`.
	const formFields = useMemo(
		() =>
			isBulk
				? fields?.map( ( field: any ) =>
						withPickedValue( field, pickedValues.current )
					)
				: fields,
		[ fields, isBulk ]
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
		pickedValues.current.clear();
	}, [ postId ] );

	const getEditsFor = async ( id: string ) => {
		if ( ! isBulk ) {
			return localEdits;
		}
		const post = await registry
			.resolveSelect( coreDataStore )
			.getEditedEntityRecord( 'postType', postType, id )
			// Without the post there's nothing to replay the picks against,
			// and its save reports the error.
			.catch( () => undefined );
		if ( ! post ) {
			return localEdits;
		}
		return replayPickedValues( pickedValues.current, post );
	};

	const onSave = async () => {
		const edits = await Promise.all( postId.map( getEditsFor ) );
		postId.forEach( ( id, index ) => {
			editEntityRecord( 'postType', postType, id, edits[ index ] );
		} );

		if ( isBulk ) {
			await Promise.allSettled(
				postId.map( ( id ) =>
					saveEditedEntityRecord( 'postType', postType, id )
				)
			);
		} else {
			await saveEditedEntityRecord( 'postType', postType, postId[ 0 ] );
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
						fields={ formFields }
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
