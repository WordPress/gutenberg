type FieldSetValue = ( args: {
	item: any;
	value: any;
} ) => Record< string, any >;

type FieldGetValue = ( args: { item: any } ) => any;

/**
 * The latest value each field of a quick edit form passed to its `setValue`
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
export type PickedValues = Map<
	string,
	{ value: unknown; setValue: FieldSetValue }
>;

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
 * A bulk edit shows no post (and a single edit is replayed the same way), so each field picks its value against the form's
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
 * The edits a quick edit makes to one post: the values picked in the form, in
 * order, each turned into edits by its field against the post as the earlier
 * picks leave it, as if the post had been edited alone.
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
