/**
 * Pure functions over block attributes: diffing a proposal into operations,
 * applying operations, detecting conflicts and clearing the pending marker.
 */
import { getBlockType } from '@wordpress/blocks';
import { decodeEntities } from '@wordpress/html-entities';
import type { SuggestionOperation } from './payload';
import { findStructuralOp } from './locate';

/**
 * Structural equality for attribute values. Handles primitives, arrays, and
 * plain objects with arbitrary key order.
 *
 * `JSON.stringify` is order-sensitive ({a:1,b:2} ≠ {b:2,a:1}), so a stringify-
 * based compare produces spurious "changed" detections when block code re-
 * emits a `style` object with reordered keys. The recursive walk avoids that.
 *
 * @param a First value.
 * @param b Second value.
 * @return True when the values are structurally equal.
 */
export function isAttributeEqual( a: any, b: any ): boolean {
	if ( a === b ) {
		return true;
	}
	if ( a === null || a === undefined || b === null || b === undefined ) {
		return false;
	}
	// One side is a primitive (typically a string from a JSON-deserialized
	// suggestion payload) and the other is a wrapper object (typically a
	// `RichTextData` instance from the live block-editor store). Compare
	// their string representations so the same logical content reads as
	// equal across the serialization boundary — otherwise `hasAttributeConflict`
	// flags every content suggestion as stale and the apply flow short-
	// circuits to a never-visible "stale" dialog.
	const aIsObject = typeof a === 'object';
	const bIsObject = typeof b === 'object';
	if ( aIsObject !== bIsObject ) {
		return String( a ) === String( b );
	}
	if ( ! aIsObject ) {
		return false;
	}
	const aIsArray = Array.isArray( a );
	const bIsArray = Array.isArray( b );
	if ( aIsArray !== bIsArray ) {
		return false;
	}
	if ( aIsArray ) {
		if ( a.length !== b.length ) {
			return false;
		}
		for ( let i = 0; i < a.length; i++ ) {
			if ( ! isAttributeEqual( a[ i ], b[ i ] ) ) {
				return false;
			}
		}
		return true;
	}
	// A key set to undefined is a key JSON leaves out: a style panel
	// writes one into a proposal the note then stores without it.
	const aKeys = Object.keys( a ).filter( ( key ) => a[ key ] !== undefined );
	const bKeys = Object.keys( b ).filter( ( key ) => b[ key ] !== undefined );
	if ( aKeys.length !== bKeys.length ) {
		return false;
	}
	// Wrapper objects like `RichTextData` hold their content in private
	// class fields, so `Object.keys()` returns an empty array for any two
	// instances regardless of the text they wrap. Fall back to a string
	// compare so two wrappers with different content don't look equal.
	if ( aKeys.length === 0 ) {
		return String( a ) === String( b );
	}
	for ( const key of aKeys ) {
		if ( ! isAttributeEqual( a[ key ], b[ key ] ) ) {
			return false;
		}
	}
	return true;
}

/** Metadata keys the system owns; a proposal never sets them. */
const SYSTEM_METADATA_KEYS = [ 'noteId', 'suggestion' ];

/** A `<` that HTML can read as the start of a tag, comment or doctype. */
const MAY_OPEN_A_TAG = /<[a-z!/?]/i;

/**
 * Whether a value may hold markup: a `<` that cannot open a tag, as in
 * `Width < height`, is text.
 *
 * @param value Attribute value.
 * @return True when a string in it may open a tag.
 */
function mayOpenATag( value: unknown ): boolean {
	return MAY_OPEN_A_TAG.test( JSON.stringify( value ) ?? '' );
}

/** Attribute sources whose value is text rather than HTML. */
const TEXT_SOURCES = [ undefined, 'attribute', 'text', 'meta' ];

/**
 * Whether a block type reads an attribute as text, so an entity in its value
 * is only an encoding. Rich text and HTML spell their text with entities. A
 * `style` is decoded where it is applied.
 *
 * @param blockName Block type name.
 * @param attribute Attribute name.
 * @return True when the attribute holds text.
 */
function holdsText(
	blockName: string | null | undefined,
	attribute: string
): boolean {
	if ( ! blockName || attribute === 'style' ) {
		return false;
	}
	const definition = getBlockType( blockName )?.attributes?.[ attribute ];
	return (
		!! definition &&
		definition.type !== 'rich-text' &&
		TEXT_SOURCES.includes( definition.source )
	);
}

function isPlainObject( value: unknown ): value is Record< string, any > {
	return (
		value !== null && typeof value === 'object' && ! Array.isArray( value )
	);
}

/**
 * A value with the HTML entities in its strings decoded.
 *
 * @param value Attribute value, or a part of it.
 * @return The decoded value.
 */
function withEntitiesDecoded( value: unknown ): unknown {
	if ( typeof value === 'string' ) {
		return decodeEntities( value );
	}
	if ( Array.isArray( value ) ) {
		return value.map( withEntitiesDecoded );
	}
	if ( ! isPlainObject( value ) ) {
		return value;
	}
	return Object.fromEntries(
		Object.entries( value ).map( ( [ key, entry ] ) => [
			key,
			withEntitiesDecoded( entry ),
		] )
	);
}

/**
 * Whether a value in a suggestion's note is the value the editor holds.
 *
 * The server stores what a user without `unfiltered_html` proposes with its
 * ampersands and stray angle brackets encoded (`?a=1&amp;b=2`), while the
 * marker holds the value as it was typed until the post is saved and
 * reloaded. The two are the same value when decoding the stored one gives
 * the typed one. After a reload the marker is filtered too, and its text
 * then matches the decoded value accept applies. Markup never matches the
 * same characters shown as text. Markup the server kept matches however it
 * spells it: KSES sorts attributes and drops a style's last semicolon. A
 * value JSON cannot hold matches the null it was stored as.
 *
 * @param stored Value read from the note.
 * @param held   Value on the block or its marker.
 * @return True when they are the same value.
 */
function isStoredValueEqual( stored: unknown, held: unknown ): boolean {
	return (
		isAttributeEqual( stored, held ) ||
		isAttributeEqual( withEntitiesDecoded( stored ), held ) ||
		( ! mayOpenATag( stored ) &&
			isAttributeEqual( stored, withEntitiesDecoded( held ) ) ) ||
		isAttributeEqual(
			withMarkupNormalized( stored ),
			withMarkupNormalized( held )
		) ||
		isAttributeEqual( stored, asJson( held ) )
	);
}

/**
 * A value with each string that holds markup reduced to a signature of that
 * markup: its tags, their attributes in name order with style declarations
 * trimmed, and its decoded text. Two spellings of the same markup then
 * compare equal, while markup never equals text.
 *
 * @param value Attribute value, or a part of it.
 * @return The value with its markup normalized.
 */
function withMarkupNormalized( value: unknown ): unknown {
	if ( typeof value === 'string' ) {
		return mayOpenATag( value ) ? markupSignature( value ) : value;
	}
	if ( Array.isArray( value ) ) {
		return value.map( withMarkupNormalized );
	}
	// A wrapper like `RichTextData` is compared as it is.
	if (
		! isPlainObject( value ) ||
		! [ Object.prototype, null ].includes( Object.getPrototypeOf( value ) )
	) {
		return value;
	}
	return Object.fromEntries(
		Object.entries( value ).map( ( [ key, entry ] ) => [
			key,
			withMarkupNormalized( entry ),
		] )
	);
}

/**
 * The signature `withMarkupNormalized` compares markup by. A template's
 * content is inert: nothing in it loads or runs.
 *
 * @param html HTML.
 * @return Signature.
 */
function markupSignature( html: string ): string {
	const template = document.createElement( 'template' );
	template.innerHTML = html;
	const tokens = ( parent: Node ): unknown[] =>
		Array.from( parent.childNodes, ( node ) => {
			if ( node.nodeType !== node.ELEMENT_NODE ) {
				return [ node.nodeType, node.nodeValue ];
			}
			const element = node as Element;
			const attributes = Array.from(
				element.attributes,
				( { name, value } ) => [
					name,
					name === 'style'
						? value
								.split( ';' )
								.map( ( declaration ) => declaration.trim() )
								.filter( Boolean )
								.join( ';' )
						: value,
				]
			).sort( ( [ a ], [ b ] ) => ( a < b ? -1 : Number( a > b ) ) );
			return [ element.localName, attributes, tokens( element ) ];
		} );
	return JSON.stringify( tokens( template.content ) );
}

/**
 * A value as JSON stores it: `undefined`, `NaN` and `Infinity` in an array
 * become null.
 *
 * @param value Attribute value.
 * @return The value after a JSON round trip, or the value when it has none.
 */
function asJson( value: unknown ): unknown {
	try {
		const json = JSON.stringify( value );
		return json === undefined ? value : JSON.parse( json );
	} catch {
		return value;
	}
}

/**
 * Whether a note's stored operations are the ones a block's marker gives,
 * with the note's values read as the server stores them.
 *
 * @param stored     Operations read from the note.
 * @param operations Operations built from the marker.
 * @return True when saving the marker would change nothing.
 */
export function areStoredOperationsEqual(
	stored: SuggestionOperation[] | null | undefined,
	operations: SuggestionOperation[]
): boolean {
	return Array.isArray( stored ) && isStoredValueEqual( stored, operations );
}

/**
 * The operation for a `metadata` proposal. `metadata` also holds the marker
 * and the note links, so the operation names only the keys the proposal
 * changes, each with its baseline; a null removes the key.
 *
 * @param live     The block's live `metadata`.
 * @param proposed The marker's proposal for it.
 * @return The operation, or null when the proposal changes nothing.
 */
function metadataOperation(
	live: unknown,
	proposed: unknown
): SuggestionOperation | null {
	if ( ! isPlainObject( proposed ) ) {
		return null;
	}
	const baseline = isPlainObject( live ) ? live : {};
	const before: Record< string, unknown > = {};
	const after: Record< string, unknown > = {};
	for ( const [ key, value ] of Object.entries( proposed ) ) {
		if (
			SYSTEM_METADATA_KEYS.includes( key ) ||
			isAttributeEqual( baseline[ key ] ?? null, value ?? null )
		) {
			continue;
		}
		before[ key ] = baseline[ key ] ?? null;
		after[ key ] = value ?? null;
	}
	return Object.keys( after ).length > 0
		? { type: 'attribute-set', attribute: 'metadata', before, after }
		: null;
}

/**
 * Build attribute-set operations from a block's proposal: one op per
 * proposed attribute whose value differs from the live (baseline) value.
 * Unchanged or absent keys are skipped.
 *
 * @param liveAttributes The block's live attributes (the baseline).
 * @param after          The marker's proposed attributes.
 * @return Operations describing the suggestion.
 */
export function operationsFromMarker(
	liveAttributes: Record< string, any > | null | undefined,
	after: Record< string, any > | null | undefined
): SuggestionOperation[] {
	const operations: SuggestionOperation[] = [];
	for ( const [ attribute, proposed ] of Object.entries( after || {} ) ) {
		if ( attribute === 'metadata' ) {
			const op = metadataOperation( liveAttributes?.metadata, proposed );
			if ( op ) {
				operations.push( op );
			}
			continue;
		}
		const before = liveAttributes?.[ attribute ];
		// A null proposal unsets the attribute.
		if ( ! isAttributeEqual( before ?? null, proposed ?? null ) ) {
			operations.push( {
				type: 'attribute-set',
				attribute,
				before: before ?? null,
				after: proposed ?? null,
			} );
		}
	}
	return operations;
}

/**
 * Build attributes that clear the `metadata.suggestion` marker on a block
 * while preserving every other metadata field. Used by Apply (after the
 * mutation lands) and by Reject (to drop the pending state).
 *
 * A proposal that rode along on a structural marker goes with it: the
 * marker's note carried the structural op and the attribute ops together,
 * so the decision on that note resolved both. Suggestions other authors
 * nested on the block stay pending.
 *
 * @param currentAttributes Block's current attributes.
 * @return Partial attributes payload safe for `updateBlockAttributes`.
 */
export function clearSuggestionMarkerAttributes(
	currentAttributes: Record< string, any > | null | undefined
): { metadata: Record< string, any > } | null {
	const meta = currentAttributes?.metadata;
	if ( ! meta || meta.suggestion === undefined ) {
		return null;
	}
	const { suggestion, ...rest } = meta;
	/*
	 * Other authors' suggestions nested on the block outlive the decision:
	 * the first takes the marker's place, carrying the rest.
	 */
	const nested: any[] = Array.isArray( suggestion?.nested )
		? suggestion.nested.filter(
				( entry: any ) =>
					entry && typeof entry === 'object' && entry.type
			)
		: [];
	if ( nested.length > 0 ) {
		const [ next, ...others ] = nested;
		return {
			metadata: {
				...rest,
				suggestion: others.length ? { ...next, nested: others } : next,
			},
		};
	}
	return { metadata: rest };
}

/**
 * A proposed `style` as its suggester typed it.
 *
 * The server stores a suggestion from a user without `unfiltered_html` with
 * its ampersands encoded (`Smith &amp; Sons`). A style string is CSS, where
 * an entity is not decoded and its `;` ends the declaration, so the value is
 * applied decoded, which is also the value accept validates. Custom CSS is
 * left alone: a proposal can only carry along what the block already has.
 *
 * @param value Proposed style, or a part of it.
 * @param key   The key the value sits under.
 * @return The value with the entities in its strings decoded.
 */
export function withStyleEntitiesDecoded( value: unknown, key = '' ): unknown {
	if ( typeof value === 'string' ) {
		return key === 'css' ? value : decodeEntities( value );
	}
	if ( Array.isArray( value ) ) {
		return value.map( ( entry ) => withStyleEntitiesDecoded( entry, key ) );
	}
	if ( value !== null && typeof value === 'object' ) {
		return Object.fromEntries(
			Object.entries( value ).map( ( [ childKey, entry ] ) => [
				childKey,
				withStyleEntitiesDecoded( entry, childKey ),
			] )
		);
	}
	return value;
}

/**
 * Apply a suggestion payload's operations to a block's current attributes
 * to produce the new attributes. Pure function — no side effects.
 *
 * A `metadata` proposal holds only the keys it changes (a new block name,
 * say, or null for a name to remove), so it is merged into the block's
 * metadata, which also carries the note links and the markers. Every other
 * attribute is replaced.
 *
 * @param currentAttributes Block's current attributes.
 * @param operations        Operations from the payload.
 * @return Merged attributes with suggestions applied.
 */
export function applyOperations(
	currentAttributes: Record< string, any > | null | undefined,
	operations: SuggestionOperation[]
): Record< string, any > {
	const result: Record< string, any > = { ...currentAttributes };
	for ( const op of operations ) {
		if ( op.type !== 'attribute-set' ) {
			continue;
		}
		if ( op.attribute !== 'metadata' ) {
			// A null proposal unsets the attribute.
			result[ op.attribute ] =
				op.attribute === 'style'
					? withStyleEntitiesDecoded( op.after ?? undefined )
					: ( op.after ?? undefined );
			continue;
		}
		if ( isPlainObject( op.after ) ) {
			const metadata = { ...result.metadata };
			for ( const [ key, value ] of Object.entries( op.after ) ) {
				if ( SYSTEM_METADATA_KEYS.includes( key ) ) {
					continue;
				}
				if ( value === null ) {
					delete metadata[ key ];
				} else {
					metadata[ key ] = value;
				}
			}
			result.metadata = metadata;
		}
	}
	return result;
}

/**
 * Whether a payload's `attribute-set` operations propose what the block's
 * marker proposes. The marker is what the canvas shows and the payload is
 * what accept applies; the two are written by separate requests, so one can
 * be ahead of the other. A value on one side only still matches when the
 * block already holds it, since applying it changes nothing, and so does a
 * value the server stored with its entities encoded.
 *
 * @param liveAttributes The block's current attributes.
 * @param proposal       The marker's proposed attributes, if any.
 * @param operations     Operations from the payload.
 * @return True when both describe the same change.
 */
export function proposalMatchesOperations(
	liveAttributes: Record< string, any > | null | undefined,
	proposal: Record< string, unknown > | null | undefined,
	operations: SuggestionOperation[]
): boolean {
	const proposed = proposal ?? {};
	const has = ( key: string ) =>
		Object.prototype.hasOwnProperty.call( proposed, key );
	const covered = new Set< string >();
	for ( const op of operations ) {
		if ( op.type !== 'attribute-set' ) {
			continue;
		}
		covered.add( op.attribute );
		const shown = has( op.attribute )
			? proposed[ op.attribute ]
			: liveAttributes?.[ op.attribute ];
		if ( ! isStoredValueEqual( op.after ?? null, shown ?? null ) ) {
			return false;
		}
	}
	return Object.keys( proposed ).every(
		( key ) =>
			covered.has( key ) ||
			isAttributeEqual(
				proposed[ key ] ?? null,
				liveAttributes?.[ key ] ?? null
			)
	);
}

/**
 * A payload's operations with each proposed value as the block's marker
 * holds it, where the note stored the same value with its entities encoded.
 * The value the reviewer saw is then the one that is checked and applied:
 * `?a=1&b=2`, not the `?a=1&amp;b=2` the server kept.
 *
 * Only for a value with no tag in it. The marker is content, which the
 * server filters on a save but a collaborator's sync does not: markup in it
 * may be markup the server took out of the note, or an entity in a link's
 * `href` that the note holds as text. Such a value lands as stored. A `<`
 * that cannot open a tag, as in `Width < height`, is text.
 *
 * After a reload the marker was filtered as well and holds the same encoded
 * value. An attribute the block reads as text then lands decoded, as it was
 * typed; a literal entity typed into one is decoded with it.
 *
 * @param proposal   The marker's proposed attributes, if any.
 * @param operations Operations from the payload.
 * @param blockName  The block's type name.
 * @return The operations; the same list when no value differs.
 */
export function operationsAsProposed(
	proposal: Record< string, unknown > | null | undefined,
	operations: SuggestionOperation[],
	blockName?: string | null
): SuggestionOperation[] {
	if ( ! proposal ) {
		return operations;
	}
	let changed = false;
	const next = operations.map( ( op ) => {
		if (
			op.type !== 'attribute-set' ||
			! Object.prototype.hasOwnProperty.call( proposal, op.attribute )
		) {
			return op;
		}
		const stored = op.after ?? null;
		let held: unknown = proposal[ op.attribute ] ?? null;
		if (
			isAttributeEqual( stored, held ) &&
			holdsText( blockName, op.attribute )
		) {
			held = withEntitiesDecoded( held );
		}
		if (
			isAttributeEqual( stored, held ) ||
			! isAttributeEqual( withEntitiesDecoded( stored ), held ) ||
			mayOpenATag( held )
		) {
			return op;
		}
		changed = true;
		return { ...op, after: held };
	} );
	return changed ? next : operations;
}

/**
 * The attributes that restore a block after `applyOperations`, covering
 * exactly the keys the apply touched. `updateBlockAttributes` is a partial
 * merge — passing the original attributes alone would leave keys that the
 * apply newly added stuck on the block (set to their `after` value), since
 * they have no entry in the original attributes to override them. Listing
 * each touched key with its original value (or `undefined` when the key was
 * added by the apply) restores the block cleanly.
 *
 * @param currentAttributes Block attributes before the apply.
 * @param operations        Operations the apply ran.
 * @return Partial attributes for `updateBlockAttributes`.
 */
export function rollbackAttributesFor(
	currentAttributes: Record< string, any > | null | undefined,
	operations: SuggestionOperation[]
): Record< string, any > {
	const rollback: Record< string, any > = {};
	for ( const op of operations ) {
		if ( op.type !== 'attribute-set' ) {
			continue;
		}
		rollback[ op.attribute ] = Object.prototype.hasOwnProperty.call(
			currentAttributes ?? {},
			op.attribute
		)
			? currentAttributes?.[ op.attribute ]
			: undefined;
	}
	return rollback;
}

/**
 * Report whether applying the suggestion's operations over the block's
 * current attributes would overwrite concurrent changes made by someone
 * else. A suggestion is considered conflicting only when the baseline
 * captured at suggest-time differs from the attribute's current value —
 * simply reopening the post after any auto-save doesn't qualify.
 *
 * @param currentAttributes Block's current attributes.
 * @param operations        Operations from the payload.
 * @return True if at least one targeted attribute has diverged.
 */
export function hasAttributeConflict(
	currentAttributes: Record< string, any > | null | undefined,
	operations: SuggestionOperation[] | null | undefined
): boolean {
	if ( ! Array.isArray( operations ) ) {
		return false;
	}
	// Inserted blocks have no pre-existing attributes — the overlay's
	// baseline for a `block-insert-after` entry is `{}`, so every
	// attribute-set op rides on `before: null`. Comparing that against the
	// live (already-typed-into) block's attributes always reads as
	// divergence, which falsely fires the staleness prompt on apply. The
	// attribute-set ops describe the inserted block's content, not an
	// overwrite of pre-existing data, so there is nothing to conflict with.
	if ( findStructuralOp( operations )?.type === 'block-insert-after' ) {
		return false;
	}
	for ( const op of operations ) {
		if ( op.type !== 'attribute-set' ) {
			continue;
		}
		/*
		 * A metadata proposal holds only the keys it changes, while the
		 * block's metadata also carries note links and markers: compare
		 * key by key.
		 */
		if (
			op.type === 'attribute-set' &&
			op.attribute === 'metadata' &&
			op.after &&
			typeof op.after === 'object'
		) {
			if (
				Object.keys( op.after ).some(
					( key ) =>
						! isAttributeEqual(
							op.before?.[ key ] ?? null,
							currentAttributes?.metadata?.[ key ] ?? null
						)
				)
			) {
				return true;
			}
			continue;
		}
		if (
			! isAttributeEqual(
				op.before ?? null,
				currentAttributes?.[ op.attribute ] ?? null
			)
		) {
			return true;
		}
	}
	return false;
}
