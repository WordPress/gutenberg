import { store as coreDataStore } from '@wordpress/core-data';
import type { BlockBindingsSource } from '@wordpress/blocks';
import { store as editorStore } from '../store';
import { unlock } from '../lock-unlock';
import type {
	BindingDispatch,
	BindingEntry,
	BindingSelect,
	PostMetaContext,
	PostMetaField,
	RegisteredPostMetaItem,
} from './types';

/**
 * Gets a list of post meta fields with their values and labels
 * to be consumed in the needed callbacks.
 * If the value is not available based on context, like in templates,
 * it falls back to the default value, label, or key.
 *
 * @param select  The select function from the data store.
 * @param context The context provided.
 * @return List of post meta fields with their value and label.
 *
 * @example
 * ```js
 * {
 *     field_1_key: {
 *         label: 'Field 1 Label',
 *         value: 'Field 1 Value',
 *     },
 *     field_2_key: {
 *         label: 'Field 2 Label',
 *         value: 'Field 2 Value',
 *     },
 *     ...
 * }
 * ```
 */
function getPostMetaFields( select: BindingSelect, context?: PostMetaContext ) {
	const { getRegisteredPostMeta } = unlock( select( coreDataStore ) );

	const registeredFields = getRegisteredPostMeta(
		context?.postType
	) as Record< string, RegisteredPostMetaItem >;
	const metaFields: PostMetaField[] = [];
	Object.entries( registeredFields ).forEach( ( [ key, props ] ) => {
		// Don't include footnotes or private fields.
		if ( key === 'footnotes' || key.charAt( 0 ) === '_' ) {
			return;
		}

		metaFields.push( {
			label: props.title || key,
			args: { key },
			default: props.default,
			type: props.type,
		} );
	} );

	return metaFields;
}

function getValue( {
	select,
	context,
	args,
	isForCopy,
}: {
	select: BindingSelect;
	context?: PostMetaContext;
	args: { key: string };
	isForCopy?: boolean;
} ) {
	const metaFields = getPostMetaFields( select, context );
	const metaField = metaFields.find(
		( field ) => field.args.key === args.key
	);

	// If the meta field was not found, it's either protected, inaccessible, or simply doesn't exist.
	if ( ! metaField ) {
		return isForCopy ? undefined : args.key;
	}

	// Without a postId, we cannot look up a meta value.
	if ( ! context?.postId ) {
		// Return the default value for the meta field if available.
		return isForCopy
			? undefined
			: metaField.default || metaField.label || args.key;
	}

	const { getEditedEntityRecord } = select( coreDataStore );
	const entityMetaValues = (
		getEditedEntityRecord(
			'postType',
			context?.postType!,
			context?.postId
		) as { meta?: Record< string, unknown > } | undefined
	 )?.meta;

	const value = entityMetaValues?.[ args.key ];
	return isForCopy
		? ( value ?? undefined )
		: ( value ?? metaField.label ?? args.key );
}

const postMeta = {
	name: 'core/post-meta',
	supportsCopy: true,
	getValues( {
		select,
		context,
		bindings,
		isForCopy,
	}: {
		select: BindingSelect;
		context?: PostMetaContext;
		bindings: Record< string, BindingEntry< { key: string } > >;
		isForCopy?: boolean;
	} ) {
		const newValues: Record< string, unknown > = {};
		for ( const [ attributeName, binding ] of Object.entries( bindings ) ) {
			const value = getValue( {
				select,
				context,
				args: binding.args,
				isForCopy,
			} );
			if ( ! isForCopy || value !== undefined ) {
				newValues[ attributeName ] = value;
			}
		}
		return newValues;
	},
	setValues( {
		dispatch,
		context,
		bindings,
	}: {
		dispatch: BindingDispatch;
		context?: PostMetaContext;
		bindings: Record< string, BindingEntry< { key: string } > >;
	} ) {
		const newMeta: Record< string, unknown > = {};
		Object.values( bindings ).forEach( ( { args, newValue } ) => {
			newMeta[ args.key ] = newValue;
		} );

		dispatch( coreDataStore ).editEntityRecord(
			'postType',
			context?.postType!,
			context?.postId!,
			{
				meta: newMeta,
			}
		);
	},
	canUserEditValue( {
		select,
		context,
		args,
	}: {
		select: BindingSelect;
		context?: PostMetaContext;
		args: { key: string };
	} ) {
		// Lock editing in query loop.
		if ( context?.query || context?.queryId ) {
			return false;
		}

		// Lock editing when `postType` is not defined.
		if ( ! context?.postType ) {
			return false;
		}

		const metaFields = getPostMetaFields( select, context );
		const hasMatchingMetaField = metaFields.some(
			( field ) => field.args.key === args.key
		);
		if ( ! hasMatchingMetaField ) {
			return false;
		}

		// Check that custom fields metabox is not enabled.
		const areCustomFieldsEnabled =
			select( editorStore ).getEditorSettings().enableCustomFields;
		if ( areCustomFieldsEnabled ) {
			return false;
		}

		// Check that the user has the capability to edit post meta.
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
	getFieldsList( { select, context } ) {
		const metaFields = getPostMetaFields(
			select as BindingSelect,
			context as PostMetaContext
		);
		// Remove 'default' property from meta fields.
		return metaFields.map(
			( { default: defaultProp, ...otherProps } ) => ( {
				...otherProps,
			} )
		);
	},
} satisfies BlockBindingsSource;

export default postMeta;
