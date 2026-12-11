type FieldSetValue = ( args: {
	item: any;
	value: any;
} ) => Record< string, any >;

type FieldGetValue = ( args: { item: any } ) => any;

/**
 * The latest value each field of a bulk edit form passed to its `setValue`
 * (e.g. `'draft'` for the status), as opposed to the edits that `setValue`
 * returned for it (e.g., `'draft'` for the status and `null` for date).
 *
 * Each entry is keyed by field id, and it maintains the picked value
 * and the `setValue` function. Entries are ordered from the field picked first
 * to the one picked last, because a later pick can override an earlier one
 * (e.g. a date picked after the status replaces the date the status dropped).
 * Picking a field again moves it to the end.
 *
 * Why keep them: `setValue` turns a picked value into edits. However, for some
 * fields, those edits depend on other fields or have side-effects
 * (e.g. updating the status also clears the date field if the previous status was `'scheduled'`).
 * Because bulk mode edits multiple posts at once, the edits can't be computed once
 * and applied to all posts. Instead, they need to be computed for each individual post on save.
 */
export type PickedValues = Map<
	string,
	{ value: unknown; setValue: FieldSetValue }
>;

/*
 * Default `setValue` for a field without its own.
 * @see packages/dataviews/src/field-types/utils/set-value-from-id.ts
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
 * Default `getValue` for a field without its own.
 * @see packages/dataviews/src/field-types/utils/get-value-from-id.ts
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
 * Wraps a field so that, in a bulk edit, every value picked for it is recorded
 * in `pickedValues`, along with the field's `setValue`.
 *
 * The wrapped field behaves as before: the form still gets the same result
 * from `setValue`.
 *
 * A call that passes the value the item already has isn't a pick, so it isn't
 * recorded. DataForm's validation makes such calls: it runs `setValue` with the
 * field's current value to build the item a custom validator checks.
 */
export function withPickedValue<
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
				pickedValues.delete( field.id ); // re-picking the value moves it to the end
				pickedValues.set( field.id, { value: args.value, setValue } );
			}
			return setValue( args );
		},
	};
}

/*
 * Computes the edits that a bulk edit applies to one post.
 *
 * The user picks values in the form. We replay those values in the order they
 * were picked. For each value, the field creates its edits from the current
 * state of the post, which includes the edits from the earlier values. The
 * result is the same as if the user had edited this post alone.
 */
export function getEditsFromPickedValues(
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
