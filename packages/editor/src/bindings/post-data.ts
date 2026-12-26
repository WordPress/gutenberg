import { __ } from '@wordpress/i18n';
import { store as coreDataStore } from '@wordpress/core-data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import type { BlockBindingsSource } from '@wordpress/blocks';
import type {
	BindingDispatch,
	BindingEntry,
	BindingSelect,
	PostDataContext,
} from './types';

// Navigation block types that use special handling for backwards compatibility
const NAVIGATION_BLOCK_TYPES = [
	'core/navigation-link',
	'core/navigation-submenu',
];

const postDataFields = [
	{
		label: __( 'Post Date' ),
		args: { field: 'date' },
		type: 'string',
	},
	{
		label: __( 'Post Modified Date' ),
		args: { field: 'modified' },
		type: 'string',
	},
	{
		label: __( 'Post Link' ),
		args: { field: 'link' },
		type: 'string',
	},
];

const postData = {
	name: 'core/post-data',
	supportsCopy: true,
	getValues( {
		select,
		context,
		bindings,
		isForCopy,
		clientId,
	}: {
		select: BindingSelect;
		context: PostDataContext;
		bindings: Record< string, BindingEntry< { field: string } > >;
		clientId: string;
		isForCopy?: boolean;
	} ) {
		/*
		 * BACKWARDS COMPATIBILITY: Hardcoded exception for navigation blocks.
		 * Required for WordPress 6.9+ navigation blocks. DO NOT REMOVE.
		 */
		const { getBlockAttributes, getBlockName } = select( blockEditorStore );
		const blockName = getBlockName( clientId );
		const isNavigationBlock = NAVIGATION_BLOCK_TYPES.includes( blockName! );

		let postId: number | string | undefined, postType: string | undefined;

		if ( isNavigationBlock ) {
			// Navigation blocks: read from block attributes
			const blockAttributes = getBlockAttributes( clientId );
			postId = blockAttributes?.id as number | string | undefined;
			postType = blockAttributes?.type as string | undefined;
		} else {
			// All other blocks: use context
			postId = context?.postId;
			postType = context?.postType;
		}

		const { getEditedEntityRecord } = select( coreDataStore );
		const entityDataValues = getEditedEntityRecord(
			'postType',
			postType!,
			postId!
		) as Record< string, unknown > | undefined;

		const newValues: Record< string, unknown > = {};
		for ( const [ attributeName, binding ] of Object.entries( bindings ) ) {
			const postDataField = postDataFields.find(
				( field ) => field.args.field === binding.args.field
			);

			if (
				isForCopy &&
				( ! postDataField ||
					entityDataValues?.[ binding.args.field ] === undefined )
			) {
				continue;
			}

			if ( ! postDataField ) {
				// If the field is unknown, return the field name.
				newValues[ attributeName ] = binding.args.field;
			} else if ( ! entityDataValues ) {
				// If the entity data does not exist, return the field label.
				newValues[ attributeName ] = postDataField.label;
			} else {
				// If the entity data exists, return the entity value.
				newValues[ attributeName ] =
					entityDataValues[ binding.args.field ];
			}
		}
		return newValues;
	},
	setValues( {
		dispatch,
		context,
		bindings,
		clientId,
		select,
	}: {
		dispatch: BindingDispatch;
		context: PostDataContext;
		bindings: Record< string, BindingEntry< { field: string } > >;
		clientId: string;
		select: BindingSelect;
	} ): boolean | void {
		const { getBlockName } = select( blockEditorStore );

		const blockName = getBlockName( clientId );

		// Navigation block types are read-only.
		// See https://github.com/WordPress/gutenberg/pull/72165.
		if ( NAVIGATION_BLOCK_TYPES.includes( blockName! ) ) {
			return false;
		}
		const newData: Record< string, unknown > = {};
		Object.values( bindings ).forEach( ( { args, newValue } ) => {
			newData[ args.field ] = newValue;
		} );

		dispatch( coreDataStore ).editEntityRecord(
			'postType',
			context?.postType!,
			context?.postId!,
			newData
		);
	},
	canUserEditValue( {
		select,
		context,
	}: {
		select: BindingSelect;
		context: PostDataContext;
	} ) {
		const { getBlockName, getSelectedBlockClientId } =
			select( blockEditorStore );
		const clientId = getSelectedBlockClientId();
		const blockName = getBlockName( clientId! );

		// Navigation block types are read-only.
		// See https://github.com/WordPress/gutenberg/pull/72165.
		if ( NAVIGATION_BLOCK_TYPES.includes( blockName! ) ) {
			return false;
		}

		// Lock editing in query loop.
		if ( context?.query || context?.queryId ) {
			return false;
		}

		// Lock editing when `postType` is not defined.
		if ( ! context?.postType ) {
			return false;
		}

		// Check that the user has the capability to edit post data.
		const canUserEdit = select( coreDataStore ).canUser( 'update', {
			kind: 'postType',
			name: context?.postType,
			id: context?.postId,
		} );
		if ( ! canUserEdit ) {
			return false;
		}

		return true;
	},
	getFieldsList( { context, select } ) {
		const selectedBlock = ( select as BindingSelect )(
			blockEditorStore
		).getSelectedBlock();
		if ( selectedBlock?.name !== 'core/post-date' ) {
			return [];
		}

		if ( ! context || ! context.postId || ! context.postType ) {
			return [];
		}

		return postDataFields;
	},
} satisfies BlockBindingsSource;

export default postData;
