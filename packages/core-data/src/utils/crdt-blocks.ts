import { v4 as uuidv4 } from 'uuid';
import fastDeepEqual from 'fast-deep-equal/es6/index.js';
import {
	getBlockType,
	getBlockTypes,
	getUnregisteredTypeHandlerName,
	parse,
	serialize,
	type Block as WPBlock,
} from '@wordpress/blocks';
import { RichTextData } from '@wordpress/rich-text';
import { LOCAL_REPAIR_ORIGIN, Y } from '@wordpress/sync';
import {
	asRichTextOffset,
	createYMap,
	isRecord,
	richTextOffsetToHtmlIndex,
	splitHtmlTag,
	tokenizeHtml,
	type HtmlStringIndex,
	type YMapRecord,
	type YMapWrap,
} from './crdt-utils';
import { getCachedRichTextData } from './crdt-text';
import {
	collapseUniqueLists,
	expandUniqueLists,
	findUniqueLists,
	type UniqueList,
} from './crdt-unique-lists';
import { Delta } from '../sync';
import { type WPBlockSelection } from '../types';

interface BlockAttributes {
	[ key: string ]: unknown;
}

interface BlockAttributeSchema {
	role?: string;
	type?: string;
	query?: Record< string, BlockAttributeSchema >;
}

interface BlockType {
	attributes?: Record< string, BlockAttributeSchema >;
	name: string;
}

// A block as represented in Gutenberg's data store.
export interface Block {
	attributes: BlockAttributes;
	clientId?: string;
	innerBlocks: Block[];
	innerContent?: Array< string | null >;
	isValid?: boolean;
	name: string;
	originalContent?: string;
	validationIssues?: string[]; // unserializable
}

// A block as represented in the CRDT document (Y.Map).
export interface YBlockRecord extends YMapRecord {
	attributes: YBlockAttributes;
	clientId: string;
	innerBlocks: YBlocks;
	isValid?: boolean;
	originalContent?: string;
	name: string;
}

export type YBlock = YMapWrap< YBlockRecord >;
export type YBlocks = Y.Array< YBlock >;

// Block attribute schema cannot be known at compile time, so we use Y.Map.
// Attribute values will be typed as the union of `Y.Text` and `unknown`.
export type YBlockAttributes = Y.Map< Y.Text | unknown >;

interface MergeCrdtBlocksOptions {
	preserveClientIds?: boolean;
}

/**
 * Optional description of where a cursor falls.
 *
 * Used to coordinate shifting of cursor when applying changes
 * to a Y.Doc with RichText instances.
 */
export type MergeCursorPosition = WPBlockSelection | null;

const serializableBlocksCache = new WeakMap< WeakKey, Block[] >();

/**
 * Recursively walk an attribute value and convert any RichTextData instances
 * to their string (HTML) representation. This is necessary for array-type and
 * object-type attributes, which can contain nested RichTextData.
 *
 * @param value The attribute value to serialize.
 * @return The value with all RichTextData instances replaced by strings.
 */
function serializeAttributeValue( value: unknown ): unknown {
	if ( value instanceof RichTextData ) {
		return value.valueOf();
	}

	// e.g. core/table `body`: [ { cells: [ { content: RichTextData } ] } ]
	if ( Array.isArray( value ) ) {
		return value.map( serializeAttributeValue );
	}

	// e.g. a single row inside core/table `body`: { cells: [ ... ] }
	if ( value && typeof value === 'object' ) {
		const result: Record< string, unknown > = {};

		for ( const [ k, v ] of Object.entries( value ) ) {
			result[ k ] = serializeAttributeValue( v );
		}
		return result;
	}

	return value;
}

function makeBlockAttributesSerializable(
	blockName: string,
	attributes: BlockAttributes
): BlockAttributes {
	const newAttributes = { ...attributes };
	for ( const [ key, value ] of Object.entries( attributes ) ) {
		if ( isLocalAttribute( blockName, key ) ) {
			delete newAttributes[ key ];
			continue;
		}

		newAttributes[ key ] = serializeAttributeValue( value );
	}

	// Store each item of a list of unique items under its own key, so that
	// collaborators who change the list at the same time do not conflict.
	return expandUniqueLists( newAttributes, getBlockUniqueLists( blockName ) );
}

/**
 * Recursively removes properties which cannot be serialized from a list of block objects.
 *
 * @param blocks Remove unserializable properties from each block object in this set.
 * @return Copies of the provided blocks without the unserializable properties.
 */
function makeBlocksSerializable( blocks: Block[] ): Block[] {
	return blocks.map( ( block: Block ) => {
		const {
			name,
			innerBlocks,
			attributes,
			/*
			 * Any validation issues discovered when loading a block are appended
			 * to the block node with a logging function, which cannot be serialized.
			 *
			 * @see import("@wordpress/blocks/src/api/parser").parseRawBlock()
			 */
			validationIssues,
			...rest
		} = block;

		return {
			...rest,
			name,
			attributes: makeBlockAttributesSerializable( name, attributes ),
			innerBlocks: makeBlocksSerializable( innerBlocks ),
		};
	} );
}

/**
 * Recursively walk an attribute value and convert any strings that correspond
 * to rich-text schema nodes into RichTextData instances. This is the inverse
 * of serializeAttributeValue and handles nested structures like table cells.
 *
 * @param schema The attribute type definition for this value.
 * @param value  The attribute value from CRDT (toJSON).
 * @return The value with rich-text strings replaced by RichTextData.
 */
function deserializeAttributeValue(
	schema: BlockAttributeSchema | undefined,
	value: unknown
): unknown {
	if ( schema?.type === 'rich-text' && typeof value === 'string' ) {
		return getCachedRichTextData( value );
	}

	// e.g. core/table `body`: [ { cells: [ { content: RichTextData } ] } ]
	if ( Array.isArray( value ) ) {
		return value.map( ( item ) =>
			deserializeAttributeValue( schema, item )
		);
	}

	// e.g. a single row inside core/table `body`: { cells: [ ... ] }
	if ( value && typeof value === 'object' ) {
		const result: Record< string, unknown > = {};

		for ( const [ key, innerValue ] of Object.entries(
			value as Record< string, unknown >
		) ) {
			result[ key ] = deserializeAttributeValue(
				schema?.query?.[ key ],
				innerValue
			);
		}

		return result;
	}

	return value;
}

/**
 * Convert blocks from their CRDT-serialized form back to the runtime form
 * expected by the block editor. Rich-text attributes are stored as Y.Text in
 * the CRDT document, which serializes to plain strings via toJSON(). This
 * function restores them to RichTextData instances so that block edit
 * components that rely on RichTextData methods (e.g. `.text`) work correctly.
 *
 * @param blocks Blocks as extracted from the CRDT document via toJSON().
 * @return Blocks with rich-text attributes restored to RichTextData.
 */
export function deserializeBlockAttributes( blocks: Block[] ): Block[] {
	return blocks.map( ( block: Block ) => {
		const { name, innerBlocks, ...rest } = block;

		// Put the items of lists of unique items back into their attributes.
		const attributes = collapseUniqueLists(
			block.attributes,
			getBlockUniqueLists( name )
		);
		const newAttributes = { ...attributes };

		for ( const [ key, value ] of Object.entries( attributes ) ) {
			const schema = getBlockAttributeSchema( name, key );

			if ( schema ) {
				newAttributes[ key ] = deserializeAttributeValue(
					schema,
					value
				);
			}
		}

		return {
			...rest,
			name,
			attributes: newAttributes,
			innerBlocks: deserializeBlockAttributes( innerBlocks ?? [] ),
		};
	} );
}

/**
 * Check whether the parser would build different blocks from the post content
 * today than the blocks stored in a persisted CRDT document.
 *
 * A persisted CRDT document stores the blocks the editor had at the time. The
 * loader decides whether to keep that document by serializing its blocks and
 * comparing the result to the saved content. Two kinds of block serialize back
 * to the markup they were loaded from, so that comparison cannot see that the
 * parser would now treat them differently:
 *
 * - A missing block, stored while its block type was unavailable (for example,
 *   its plugin was deactivated). Once the type is registered again, the parser
 *   would build the real block.
 * - An invalid block, stored while its markup did not match its block type's
 *   save output (for example, after a plugin update). Once the block type or a
 *   deprecation accepts the markup again, the parser would build a valid block.
 *
 * The reverse of the first case also applies: a block whose type is no longer
 * registered cannot be edited or serialized by this client.
 *
 * @param blocks Blocks as stored in the CRDT document, as plain objects.
 * @return True when at least one block should be re-parsed from the content.
 */
export function shouldReparseBlocks( blocks: Block[] ): boolean {
	const missingBlockName = getUnregisteredTypeHandlerName();

	return blocks.some( ( block ) => {
		if ( block.name === missingBlockName ) {
			const { originalName } = block.attributes ?? {};

			if (
				'string' === typeof originalName &&
				getBlockType( originalName )
			) {
				return true;
			}
		} else if ( ! getBlockType( block.name ) ) {
			return true;
		} else if ( false === block.isValid && isBlockValidNow( block ) ) {
			return true;
		}

		return shouldReparseBlocks( block.innerBlocks ?? [] );
	} );
}

/**
 * Check whether a block stored as invalid would parse as valid now.
 *
 * An invalid block serializes back to the markup it was loaded from, so
 * parsing that markup again asks the same question the editor asked when it
 * loaded the post, including any deprecations added since.
 *
 * @param block A block stored with `isValid: false`.
 * @return True when the parser would now build a valid block from its markup.
 */
function isBlockValidNow( block: Block ): boolean {
	const [ reparsedBlock ] = parse( serialize( [ block as WPBlock ] ) );

	return true === reparsedBlock?.isValid;
}

/**
 * @param gblock      The block from the editor.
 * @param storedBlock The block from the CRDT document, as plain data.
 */
function areBlocksEqual( gblock: Block, storedBlock: Block ): boolean {
	// we must not sync clientId, as this can't be generated consistently and
	// hence will lead to merge conflicts.
	const overwrites = {
		innerBlocks: null,
		clientId: null,
	};
	const res = fastDeepEqual(
		Object.assign( {}, gblock, overwrites ),
		Object.assign( {}, storedBlock, overwrites )
	);
	const inners = gblock.innerBlocks || [];
	const yinners = storedBlock.innerBlocks;
	return (
		res &&
		inners.length === yinners?.length &&
		inners.every( ( block: Block, i: number ) =>
			areBlocksEqual( block, yinners[ i ] )
		)
	);
}

function createNewYAttributeMap(
	blockName: string,
	attributes: BlockAttributes
): YBlockAttributes {
	return new Y.Map(
		Object.entries( attributes ).map(
			( [ attributeName, attributeValue ] ) => {
				return [
					attributeName,
					createNewYAttributeValue(
						blockName,
						attributeName,
						attributeValue
					),
				];
			}
		)
	);
}

function createNewYAttributeValue(
	blockName: string,
	attributeName: string,
	attributeValue: unknown
): Y.Text | Y.Array< unknown > | Y.Map< unknown > | unknown {
	const schema = getBlockAttributeSchema( blockName, attributeName );
	return createYValueFromSchema( schema, attributeValue );
}

/**
 * Recursively create the appropriate Y.js type for a value based on its
 * block-attribute schema.
 *
 * - `rich-text`          -> Y.Text
 * - `array`  with query  -> Y.Array of Y.Maps
 * - `object` with query  -> Y.Map
 * - anything else        -> plain value (unchanged)
 *
 * @param schema The attribute type definition.
 * @param value  The plain JS value to convert.
 * @return A Y.js type or the original value.
 */
function createYValueFromSchema(
	schema: BlockAttributeSchema | undefined,
	value: unknown
): Y.Text | Y.Array< unknown > | Y.Map< unknown > | unknown {
	if ( ! schema ) {
		return value;
	}

	if ( schema.type === 'rich-text' ) {
		return new Y.Text( value?.toString() ?? '' );
	}

	if ( schema.type === 'array' && schema.query && Array.isArray( value ) ) {
		const query = schema.query;
		const yArray = new Y.Array< Y.Map< unknown > >();

		yArray.insert(
			0,
			value.map( ( item ) => createYMapFromQuery( query, item ) )
		);

		return yArray;
	}

	if ( schema.type === 'object' && schema.query && isRecord( value ) ) {
		return createYMapFromQuery( schema.query, value );
	}

	return value;
}

/**
 * Create a Y.Map from a plain object, using a query schema to decide which
 * properties should become nested Y.js types (Y.Text, Y.Array, Y.Map).
 *
 * @param query The query schema defining the properties.
 * @param obj   The plain object to convert.
 * @return A Y.Map with typed values.
 */
function createYMapFromQuery(
	query: Record< string, BlockAttributeSchema >,
	obj: unknown
): Y.Map< unknown > {
	if ( ! isRecord( obj ) ) {
		return new Y.Map();
	}

	const entries: [ string, unknown ][] = Object.entries( obj ).map(
		( [ key, val ] ): [ string, unknown ] => {
			const subSchema = query[ key ];
			return [ key, createYValueFromSchema( subSchema, val ) ];
		}
	);

	return new Y.Map( entries );
}

function createNewYBlock( block: Block ): YBlock {
	return createYMap< YBlockRecord >(
		Object.fromEntries(
			Object.entries( block ).map( ( [ key, value ] ) => {
				switch ( key ) {
					case 'attributes': {
						return [
							key,
							createNewYAttributeMap( block.name, value ),
						];
					}

					case 'innerBlocks': {
						const innerBlocks = new Y.Array();

						// If not an array, set to empty Y.Array.
						if ( ! Array.isArray( value ) ) {
							return [ key, innerBlocks ];
						}

						innerBlocks.insert(
							0,
							value.map( ( innerBlock: Block ) =>
								createNewYBlock( innerBlock )
							)
						);

						return [ key, innerBlocks ];
					}

					default:
						return [ key, value ];
				}
			} )
		)
	);
}

/**
 * Serialize a value to a string that does not depend on property order.
 *
 * @param value The value to serialize.
 * @return The serialized value.
 */
function stableStringify( value: unknown ): string {
	return JSON.stringify( value, ( _key, nested ) => {
		if ( ! isRecord( nested ) ) {
			return nested;
		}

		return Object.fromEntries(
			Object.keys( nested )
				.sort()
				.map( ( key ) => [ key, nested[ key ] ] )
		);
	} );
}

/**
 * Describe a block as a string, to recognize the same block in the editor
 * and in the CRDT document: its type and its text, and its inner blocks the
 * same way. A block with no text is described by its attributes.
 *
 * Text alone still recognizes a block when other data differs between
 * sessions. For example, the parser sets `originalContent` and a block added
 * in the editor has none.
 *
 * @param block The block, as plain data.
 * @return The key.
 */
function getBlockKey( block: Block ): string {
	const attributes = block.attributes ?? {};
	const schema = getCachedBlockAttributeSchema( block.name );
	const texts: string[] = [];

	for ( const [ attributeName, definition ] of schema?.attributes ?? [] ) {
		const value = attributes[ attributeName ];

		if (
			'rich-text' === definition.type &&
			'string' === typeof value &&
			'' !== value
		) {
			texts.push( attributeName + '=' + value );
		}
	}

	let ownKey = texts.join( '\n' );

	if ( 0 === texts.length ) {
		ownKey = stableStringify( attributes );
	}

	// A stored block from a damaged document may hold any value here.
	let innerBlocks: Block[] = [];

	if ( Array.isArray( block.innerBlocks ) ) {
		innerBlocks = block.innerBlocks;
	}

	return (
		block.name +
		'\n' +
		ownKey +
		'[' +
		innerBlocks.map( getBlockKey ).join( ',' ) +
		']'
	);
}

/**
 * Find the entries of two lists that have the same key, keeping them in
 * order. Only keys that appear exactly once in each list count, so identical
 * blocks are never told apart by guessing. Among those, the largest set that
 * keeps the same order in both lists is returned. An entry that moved is left
 * out.
 *
 * @param storedKeys   A key for each stored block.
 * @param incomingKeys A key for each incoming block.
 * @param ignoredKey   A key to leave out, so that its block counts as moved.
 * @return Pairs of [ stored index, incoming index ], in order.
 */
function matchByUniqueKey(
	storedKeys: string[],
	incomingKeys: string[],
	ignoredKey?: string
): Array< [ number, number ] > {
	// Maps a key to its index, or to -1 when the key appears more than once.
	const indexByKey = ( keys: string[] ) => {
		const indexes = new Map< string, number >();

		keys.forEach( ( key, index ) => {
			if ( indexes.has( key ) ) {
				indexes.set( key, -1 );
			} else {
				indexes.set( key, index );
			}
		} );

		return indexes;
	};

	const storedIndexes = indexByKey( storedKeys );
	const incomingIndexes = indexByKey( incomingKeys );
	const candidates: Array< [ number, number ] > = [];

	incomingKeys.forEach( ( key, incomingIndex ) => {
		const storedIndex = storedIndexes.get( key ) ?? -1;

		if (
			key !== ignoredKey &&
			storedIndex >= 0 &&
			incomingIndexes.get( key ) === incomingIndex
		) {
			candidates.push( [ storedIndex, incomingIndex ] );
		}
	} );

	// Candidates are ordered by incoming index. Keep the longest run whose
	// stored indexes also increase (longest increasing subsequence).
	const tails: number[] = [];
	const previous: number[] = [];

	candidates.forEach( ( [ storedIndex ], candidateIndex ) => {
		let low = 0;
		let high = tails.length;

		while ( low < high ) {
			const middle = Math.floor( ( low + high ) / 2 );

			if ( candidates[ tails[ middle ] ][ 0 ] < storedIndex ) {
				low = middle + 1;
			} else {
				high = middle;
			}
		}

		previous[ candidateIndex ] = tails[ low - 1 ] ?? -1;
		tails[ low ] = candidateIndex;
	} );

	const matches: Array< [ number, number ] > = [];

	for (
		let candidateIndex = tails[ tails.length - 1 ] ?? -1;
		candidateIndex >= 0;
		candidateIndex = previous[ candidateIndex ]
	) {
		matches.unshift( candidates[ candidateIndex ] );
	}

	return matches;
}

/**
 * Decide which stored block is the same block as each incoming block. The
 * caller updates that stored block in place.
 *
 * A block is recognized by its clientId when both sides know it. A session
 * that has just loaded the post has new clientIds from the parser, so other
 * blocks are recognized by their text or data. What is left between two
 * recognized blocks is matched by position. This covers a block whose text
 * was edited or whose type was changed.
 *
 * Stored blocks left without a match are deleted by the caller, and incoming
 * blocks left without a match are inserted. A moved block is therefore
 * deleted and inserted again, and the blocks it passed are left alone. Yjs
 * has no operation to move an item.
 *
 * Matching by position alone rewrites every block between an added, removed
 * or moved block and the next equal block with the data of its neighbour.
 * Each rewrite leaves deleted content in the document for good.
 *
 * @param storedBlocks     The stored blocks in the range being merged, as
 *                         plain data.
 * @param incomingBlocks   The incoming blocks in the range being merged.
 * @param selectedClientId The clientId of the block the user's cursor is in.
 * @return For each incoming block, the index of the stored block it is. -1
 *         when it is a new block.
 */
function matchBlocks(
	storedBlocks: Block[],
	incomingBlocks: Block[],
	selectedClientId?: string
): number[] {
	const getKeys = ( blocks: Block[], otherBlocks: Block[] ) => {
		const otherClientIds = new Set(
			otherBlocks.map( ( block ) => block.clientId )
		);

		return blocks.map( ( block ) => {
			if ( block.clientId && otherClientIds.has( block.clientId ) ) {
				return 'clientId:' + block.clientId;
			}

			return 'data:' + getBlockKey( block );
		} );
	};
	const storedKeys = getKeys( storedBlocks, incomingBlocks );
	const incomingKeys = getKeys( incomingBlocks, storedBlocks );
	let recognized = matchByUniqueKey( storedKeys, incomingKeys );

	// When two neighbours swap places, either one could be the block that
	// moved. The block the user's cursor is in is the one they moved, so
	// count it as moved when that recognizes as many blocks.
	let selectedIndex = -1;

	if ( selectedClientId ) {
		selectedIndex = incomingBlocks.findIndex(
			( block ) => block.clientId === selectedClientId
		);
	}

	if ( selectedIndex >= 0 ) {
		const withoutSelected = matchByUniqueKey(
			storedKeys,
			incomingKeys,
			incomingKeys[ selectedIndex ]
		);

		if ( withoutSelected.length >= recognized.length ) {
			recognized = withoutSelected;
		}
	}

	const storedIndexes: number[] = new Array( incomingBlocks.length ).fill(
		-1
	);
	let storedCursor = 0;
	let incomingCursor = 0;

	// The closing entry handles the blocks after the last recognized block.
	for ( const [ storedIndex, incomingIndex ] of [
		...recognized,
		[ storedBlocks.length, incomingBlocks.length ],
	] ) {
		// Between two recognized blocks, match what is left by position.
		while ( storedCursor < storedIndex && incomingCursor < incomingIndex ) {
			storedIndexes[ incomingCursor++ ] = storedCursor++;
		}

		if ( incomingIndex < incomingBlocks.length ) {
			storedIndexes[ incomingIndex ] = storedIndex;
		}

		storedCursor = storedIndex + 1;
		incomingCursor = incomingIndex + 1;
	}

	return storedIndexes;
}

/**
 * Merge incoming block data into the local Y.Doc.
 * This function is called to sync local block changes to a shared Y.Doc.
 *
 * @param yblocks         The blocks in the local Y.Doc.
 * @param incomingBlocks  Gutenberg blocks being synced.
 * @param attributeCursor When provided, describes a selection cursor falling within a
 *                        RichText field associated with a specific block and attribute.
 *                        Derived from the changes that produced the blocks.
 * @param options         Optional settings for the merge operation.
 */
export function mergeCrdtBlocks(
	yblocks: YBlocks,
	incomingBlocks: Block[],
	attributeCursor: MergeCursorPosition,
	options: MergeCrdtBlocksOptions = {}
): void {
	// Ensure we are working with serializable block data.
	if ( ! serializableBlocksCache.has( incomingBlocks ) ) {
		serializableBlocksCache.set(
			incomingBlocks,
			makeBlocksSerializable( incomingBlocks )
		);
	}

	const incomingBlocksToSync =
		serializableBlocksCache.get( incomingBlocks ) ?? [];

	// This is a rudimentary diff implementation similar to the y-prosemirror diffing
	// approach.
	// A better implementation would also diff the textual content and represent it
	// using a Y.Text type.
	// However, at this time it makes more sense to keep this algorithm generic to
	// support all kinds of block types.
	// Ideally, we ensure that block data structure have a consistent data format.
	// E.g.:
	//   - textual content (using rich-text formatting?) may always be stored under `block.text`
	//   - local information that shouldn't be shared (e.g. clientId or isDragging) is stored under `block.private`
	//
	// @credit Kevin Jahns (dmonad)
	// @link https://github.com/WordPress/gutenberg/pull/68483
	const numOfCommonEntries = Math.min(
		incomingBlocksToSync.length ?? 0,
		yblocks.length
	);

	// The stored blocks as plain data, read once for all comparisons below.
	const storedBlocks: Block[] = yblocks.toJSON();

	let left = 0;
	let right = 0;

	// skip equal blocks from left
	for (
		;
		left < numOfCommonEntries &&
		areBlocksEqual( incomingBlocksToSync[ left ], storedBlocks[ left ] );
		left++
	) {
		/* nop */
	}

	// skip equal blocks from right
	for (
		;
		right < numOfCommonEntries - left &&
		areBlocksEqual(
			incomingBlocksToSync[ incomingBlocksToSync.length - right - 1 ],
			storedBlocks[ storedBlocks.length - right - 1 ]
		);
		right++
	) {
		/* nop */
	}

	// The blocks between the equal ends are the ones that changed. Find the
	// stored block that each incoming block is, so that adding, removing or
	// moving a block does not rewrite the blocks around it.
	const localYBlocks = yblocks.slice( left, yblocks.length - right );
	const storedMiddle = storedBlocks.slice(
		left,
		storedBlocks.length - right
	);
	const incomingMiddle = incomingBlocksToSync.slice(
		left,
		incomingBlocksToSync.length - right
	);
	const storedIndexes = matchBlocks(
		storedMiddle,
		incomingMiddle,
		attributeCursor?.clientId
	);

	const matchedStoredIndexes = new Set( storedIndexes );

	// deletes: stored blocks that are no incoming block. Start from the end,
	// so that the indexes before stay valid.
	for ( let i = localYBlocks.length - 1; i >= 0; i-- ) {
		if ( ! matchedStoredIndexes.has( i ) ) {
			// The block may be inserted again here or in another block, that
			// is, moved. Remember it, so that edits peers make to it before
			// they see the move are kept.
			addMovedBlock(
				yblocks,
				localYBlocks[ i ],
				( item ) => ! item.deleted
			);
			yblocks.delete( left + i, 1 );
		}
	}

	// inserts and updates
	for ( let i = 0; i < incomingMiddle.length; i++ ) {
		const incomingYBlock = incomingMiddle[ i ];
		const storedIndex = storedIndexes[ i ];

		if ( storedIndex < 0 ) {
			yblocks.insert( left + i, [ createNewYBlock( incomingYBlock ) ] );
			continue;
		}

		if ( areBlocksEqual( incomingYBlock, storedMiddle[ storedIndex ] ) ) {
			continue;
		}

		const localYBlock = localYBlocks[ storedIndex ];

		Object.entries( incomingYBlock ).forEach(
			( [ incomingBlockProperty, incomingBlockPropertyValue ] ) => {
				switch ( incomingBlockProperty ) {
					case 'attributes': {
						const localAttributes = localYBlock.get(
							incomingBlockProperty
						);
						const incomingAttributes = incomingBlockPropertyValue;

						// When the local block has no attributes, adopt the incoming set.
						if ( ! localAttributes ) {
							localYBlock.set(
								incomingBlockProperty,
								createNewYAttributeMap(
									incomingYBlock.name,
									incomingAttributes
								)
							);
							break;
						}

						// Otherwise the attributes need to be merged.
						Object.entries( incomingAttributes ).forEach(
							( [
								incomingAttributeName,
								incomingAttributeValue,
							] ) => {
								const currentAttribute = localAttributes?.get(
									incomingAttributeName
								);

								const isExpectedType = isExpectedAttributeType(
									incomingYBlock.name,
									incomingAttributeName,
									currentAttribute
								);

								// Y types (Y.Text, Y.Array, Y.Map) cannot be
								// compared with fastDeepEqual against plain values.
								// Delegate to mergeYValue which handles no-op
								// detection at the edges.
								const isYType =
									currentAttribute instanceof Y.AbstractType;

								const isAttributeChanged =
									! isExpectedType ||
									isYType ||
									! fastDeepEqual(
										currentAttribute,
										incomingAttributeValue
									);

								if ( isAttributeChanged ) {
									updateYBlockAttribute(
										incomingYBlock.name,
										incomingYBlock.clientId,
										incomingAttributeName,
										incomingAttributeValue,
										localAttributes,
										attributeCursor
									);
								}
							}
						);

						// Delete any attributes that are no longer present.
						localAttributes.forEach(
							( _attrValue: unknown, attrName: string ) => {
								if (
									! incomingBlockPropertyValue.hasOwnProperty(
										attrName
									)
								) {
									localAttributes.delete( attrName );
								}
							}
						);

						break;
					}

					case 'innerBlocks': {
						// Recursively merge innerBlocks
						let yInnerBlocks = localYBlock.get(
							incomingBlockProperty
						);

						if ( ! ( yInnerBlocks instanceof Y.Array ) ) {
							yInnerBlocks = new Y.Array< YBlock >();
							localYBlock.set(
								incomingBlockProperty,
								yInnerBlocks
							);
						}

						mergeCrdtBlocks(
							yInnerBlocks,
							incomingBlockPropertyValue ?? [],
							attributeCursor,
							options
						);
						break;
					}

					case 'clientId': {
						// Code Editor changes reparse raw HTML on every
						// keystroke and regenerate fresh clientIds. Keep Y.Doc
						// clientIds stable for the code editor so peers do not
						// remount unchanged blocks on every edit.
						if ( options.preserveClientIds ) {
							break;
						}

						// Otherwise, accept new clientIds from updates
						if (
							incomingBlockPropertyValue !==
							localYBlock.get( incomingBlockProperty )
						) {
							localYBlock.set(
								incomingBlockProperty,
								incomingBlockPropertyValue
							);
						}
						break;
					}

					default:
						if (
							! fastDeepEqual(
								incomingYBlock[ incomingBlockProperty ],
								localYBlock.get( incomingBlockProperty )
							)
						) {
							localYBlock.set(
								incomingBlockProperty,
								incomingBlockPropertyValue
							);
						}
				}
			}
		);
		localYBlock.forEach( ( _v, k ) => {
			if ( ! incomingYBlock.hasOwnProperty( k ) ) {
				localYBlock.delete( k );
			}
		} );
	}

	// remove duplicate clientids
	const knownClientIds = new Set< string >();
	for ( let j = 0; j < yblocks.length; j++ ) {
		const yblock: YBlock = yblocks.get( j );

		let clientId = yblock.get( 'clientId' );

		if ( ! clientId ) {
			continue;
		}

		if ( knownClientIds.has( clientId ) ) {
			clientId = uuidv4();
			yblock.set( 'clientId', clientId );
		}
		knownClientIds.add( clientId );
	}
}

/*
 * Yjs has no operation to move an item, so a block that moves is deleted and
 * inserted again. An edit that a peer makes to the block before the peer sees
 * the move goes into the deleted block, and Yjs deletes it too. An undo or a
 * redo of a move does the same to edits that peers made after the move.
 *
 * The peer that moved the block carries such edits over to the block that
 * lives on: text typed into rich-text values, and plain attribute values.
 * Only that peer can read the deleted block, because its undo manager keeps
 * the deleted items from being garbage collected.
 *
 * Prototype: this reads Yjs private internals on purpose (underscore fields,
 * items, the struct store, delete sets and the undo manager's stack items),
 * because the public API cannot see deleted content. Not proposed for merge.
 */

type DeleteSet = ReturnType< typeof Y.createDeleteSet >;
type IsShown = ( item: Y.Item ) => boolean;

// A rich-text value of a moved block.
interface MovedText {
	attributeName: string;
	// The value in the deleted block.
	ytext: Y.Text;
	// The characters the value showed when the block moved, and that text.
	shown: DeleteSet;
	value: string;
}

// A moved block, or one of its inner blocks, as it was when it moved.
interface MovedAttributes {
	clientId: string;
	// The attributes of the deleted block.
	attributes: Y.Map< unknown >;
	// Its attribute values that are not Yjs types.
	values: Map< string, unknown >;
	texts: MovedText[];
}

interface MovedBlock {
	// The top-level blocks, where the block that lives on is looked up. A
	// block can move into or out of another block.
	root: YBlocks;
	// The list the block was deleted from, and its clientId.
	parent: YBlocks;
	clientId: string;
	blocks: MovedAttributes[];
}

// The blocks this client moved, newest last. An edit made to a moved block
// arrives within a few sync rounds, so only the latest moves are kept.
const movedBlocksByDoc = new WeakMap< Y.Doc, MovedBlock[] >();
const MAX_MOVED_BLOCKS = 50;

// Reads a value of a Y.Map. Unlike Y.Map.get(), it also reads a deleted map.
function readKey( ymap: Y.AbstractType< any >, key: string, isShown: IsShown ) {
	const item = ymap._map.get( key );

	return item && isShown( item )
		? item.content.getContent()[ item.length - 1 ]
		: undefined;
}

// The characters of a text that `isIncluded` accepts, in order.
function readText(
	ytext: Y.Text,
	isIncluded: ( id: Y.ID, item: Y.Item ) => boolean
) {
	let value = '';

	for ( let item = ytext._start; item; item = item.right ) {
		if ( item.content instanceof Y.ContentString ) {
			const { str } = item.content;

			for ( let i = 0; i < str.length; i++ ) {
				if (
					isIncluded(
						Y.createID( item.id.client, item.id.clock + i ),
						item
					)
				) {
					value += str[ i ];
				}
			}
		}
	}

	return value;
}

// A block and its inner blocks, as `isShown` sees them.
function getMovedAttributes(
	yblock: Y.AbstractType< any >,
	isShown: IsShown
): MovedAttributes[] {
	const clientId = readKey( yblock, 'clientId', isShown );
	const attributes = readKey( yblock, 'attributes', isShown );
	const innerBlocks = readKey( yblock, 'innerBlocks', isShown );
	const blocks: MovedAttributes[] = [];

	if ( 'string' === typeof clientId && attributes instanceof Y.Map ) {
		const moved: MovedAttributes = {
			clientId,
			attributes,
			values: new Map(),
			texts: [],
		};

		for ( const attributeName of attributes._map.keys() ) {
			const value = readKey( attributes, attributeName, isShown );

			if ( ! ( value instanceof Y.AbstractType ) ) {
				moved.values.set( attributeName, value );
			}

			if ( ! ( value instanceof Y.Text ) ) {
				continue;
			}

			const shown = Y.createDeleteSet();

			for ( let char = value._start; char; char = char.right ) {
				if ( char.countable && isShown( char ) ) {
					const ranges = shown.clients.get( char.id.client ) ?? [];
					ranges.push( { clock: char.id.clock, len: char.length } );
					shown.clients.set( char.id.client, ranges );
				}
			}

			const sorted = Y.mergeDeleteSets( [ shown ] );

			moved.texts.push( {
				attributeName,
				ytext: value,
				shown: sorted,
				value: readText( value, ( id ) => Y.isDeleted( sorted, id ) ),
			} );
		}

		blocks.push( moved );
	}

	if ( innerBlocks instanceof Y.Array ) {
		for ( let item = innerBlocks._start; item; item = item.right ) {
			const innerBlock = item.content.getContent()[ 0 ];

			if ( isShown( item ) && innerBlock instanceof Y.Map ) {
				blocks.push( ...getMovedAttributes( innerBlock, isShown ) );
			}
		}
	}

	return blocks;
}

// The top-level blocks that a list of blocks belongs to.
function getRootBlocks( yblocks: YBlocks ): YBlocks {
	let root = yblocks;

	// innerBlocks belongs to a block, which belongs to a list of blocks.
	while (
		root._item?.parent instanceof Y.Map &&
		root._item.parent._item?.parent instanceof Y.Array
	) {
		root = root._item.parent._item.parent as YBlocks;
	}

	return root;
}

function findBlock( yblocks: YBlocks, clientId: string ): YBlock | undefined {
	for ( const yblock of yblocks.toArray() ) {
		// A peer can store anything in the list.
		if ( ! ( yblock instanceof Y.Map ) ) {
			continue;
		}

		if ( yblock.get( 'clientId' ) === clientId ) {
			return yblock;
		}

		const innerBlocks = yblock.get( 'innerBlocks' );
		const found =
			innerBlocks instanceof Y.Array
				? findBlock( innerBlocks, clientId )
				: undefined;

		if ( found ) {
			return found;
		}
	}

	return undefined;
}

// The attributes of the block that lives on, for a moved block.
function findLiveAttributes(
	root: YBlocks,
	moved: MovedAttributes
): YBlockAttributes | undefined {
	const attributes = findBlock( root, moved.clientId )?.get( 'attributes' );

	return attributes instanceof Y.Map && attributes !== moved.attributes
		? attributes
		: undefined;
}

/**
 * Apply to `live` the change from `base` to `theirs`, rebased over the change
 * from `base` to what `live` holds now. Uses the same HTML-aware diff as
 * mergeRichTextUpdate.
 *
 * @param live   The value to update.
 * @param base   The text both changes start from.
 * @param theirs The text with the change to carry over.
 */
function carryOverText( live: Y.Text, base: string, theirs: string ): void {
	const diffOptions = { tokenizer: tokenizeHtml, splitToken: splitHtmlTag };
	const baseDelta = new Delta( [ { insert: base } ] );
	const change = baseDelta.diff(
		new Delta( [ { insert: theirs } ] ),
		diffOptions
	);
	const ours = baseDelta.diff( new Delta( live.toDelta() ), diffOptions );

	live.applyDelta( ours.transform( change, true ).ops );
}

/**
 * The ids of `ids` and of the copies that undo and redo steps have made of
 * them since: an undo or a redo restores an item as a new copy, and the undo
 * manager follows `redone` to find it, too.
 *
 * @param doc The document.
 * @param ids The ids to follow.
 */
function withRedoneCopies( doc: Y.Doc, ids: DeleteSet ): DeleteSet {
	const all = Y.createDeleteSet();
	const queue: Array< [ number, number, number ] > = [];

	ids.clients.forEach( ( ranges, client ) =>
		ranges.forEach( ( { clock, len } ) =>
			queue.push( [ client, clock, len ] )
		)
	);

	for ( let next = queue.pop(); next; next = queue.pop() ) {
		const [ client, clock, len ] = next;
		const ranges = all.clients.get( client ) ?? [];
		ranges.push( { clock, len } );
		all.clients.set( client, ranges );

		// A copy has the length of what it copies, and splits with it.
		for ( let at = clock; at < clock + len; ) {
			const struct = Y.getItem( doc.store, Y.createID( client, at ) );
			const offset = at - struct.id.clock;
			const length = Math.min( struct.length - offset, clock + len - at );

			if ( struct instanceof Y.Item && struct.redone ) {
				queue.push( [
					struct.redone.client,
					struct.redone.clock + offset,
					length,
				] );
			}

			at += length;
		}
	}

	return Y.mergeDeleteSets( [ all ] );
}

function addMovedBlock(
	parent: YBlocks,
	yblock: Y.AbstractType< any >,
	isShown: IsShown
): void {
	const doc = parent.doc;

	// A peer can store anything in the list.
	if ( ! ( yblock instanceof Y.Map ) ) {
		return;
	}

	const clientId = readKey( yblock, 'clientId', isShown );

	if ( ! doc || 'string' !== typeof clientId ) {
		return;
	}

	if ( ! movedBlocksByDoc.has( doc ) ) {
		doc.on( 'afterTransaction', keepPeerEditsInMovedBlocks );
	}

	const movedBlocks = movedBlocksByDoc.get( doc ) ?? [];
	movedBlocks.push( {
		root: getRootBlocks( parent ),
		parent,
		clientId,
		blocks: getMovedAttributes( yblock, isShown ),
	} );
	movedBlocksByDoc.set( doc, movedBlocks.slice( -MAX_MOVED_BLOCKS ) );
}

/**
 * Runs after each transaction on a document that this client deleted blocks
 * in. Only a deleted block whose clientId lives on elsewhere has moved.
 *
 * - A change from a peer that edited a moved block before it saw the move:
 *   the new characters and attribute values are carried over to the block
 *   that lives on. When the peer also moved the block, the second, equal copy
 *   is removed.
 * - An undo or a redo that moves a block back or again: edits in the block it
 *   deletes that the step does not undo on purpose (peers made them, or they
 *   were carried over) are carried over to the block it restores.
 *
 * The changes are made in one transaction with the repair origin. It is
 * synced and shown in the editor, but it is not a step in the undo history.
 *
 * @param transaction The finished transaction.
 */
function keepPeerEditsInMovedBlocks( transaction: Y.Transaction ): void {
	const { doc, origin } = transaction;
	const movedBlocks = movedBlocksByDoc.get( doc ) ?? [];
	const changes: Array< () => void > = [];
	const deletedItems: Y.Item[] = [];

	if ( transaction.local && ! ( origin instanceof Y.UndoManager ) ) {
		return;
	}

	Y.iterateDeletedStructs( transaction, transaction.deleteSet, ( struct ) => {
		if ( struct instanceof Y.Item ) {
			deletedItems.push( struct );
		}
	} );

	if ( origin instanceof Y.UndoManager ) {
		const stackItem = origin.currStackItem;
		const undone = stackItem
			? withRedoneCopies( doc, stackItem.insertions )
			: Y.createDeleteSet();
		const isShown = ( item: Y.Item ) =>
			! item.deleted || Y.isDeleted( transaction.deleteSet, item.id );

		for ( const item of deletedItems ) {
			const parent = item.parent;

			if ( ! ( item.content instanceof Y.ContentType ) ) {
				continue;
			}

			const yblock = item.content.type;

			// A block deleted from a list that lives on.
			if (
				! stackItem ||
				! ( yblock instanceof Y.Map ) ||
				! ( parent instanceof Y.Array ) ||
				parent._item?.deleted
			) {
				continue;
			}

			const root = getRootBlocks( parent as YBlocks );
			const clientId = readKey( yblock, 'clientId', isShown );

			// Only a block that the step moved: its clientId lives on.
			if (
				'string' !== typeof clientId ||
				! findBlock( root, clientId )
			) {
				continue;
			}

			// What the step undoes on purpose: what it removes.
			const isUndone = ( id: Y.ID ) => Y.isDeleted( undone, id );

			for ( const moved of getMovedAttributes( yblock, isShown ) ) {
				const live = findLiveAttributes( root, moved );

				for ( const text of moved.texts ) {
					const ytext = live?.get( text.attributeName );
					const base = readText(
						text.ytext,
						( id ) =>
							Y.isDeleted( text.shown, id ) && isUndone( id )
					);

					if ( ytext instanceof Y.Text && base !== text.value ) {
						changes.push( () =>
							carryOverText( ytext, base, text.value )
						);
					}
				}

				moved.values.forEach( ( value, attributeName ) => {
					const valueItem =
						moved.attributes._map.get( attributeName );

					if (
						live &&
						valueItem &&
						! isUndone( valueItem.id ) &&
						! fastDeepEqual( live.get( attributeName ), value )
					) {
						// A peer may have removed the attribute.
						changes.push( () =>
							undefined === value
								? live.delete( attributeName )
								: live.set( attributeName, value )
						);
					}
				} );
			}

			// Keep edits that peers make before they see this step, too.
			addMovedBlock( parent as YBlocks, yblock, isShown );
		}
	} else {
		// An edit to a deleted block arrives as deleted items, and Yjs does not
		// list a deleted type in `transaction.changed`, so the edited types are
		// the parents of the deleted items.
		const changedTypes = new Set(
			deletedItems.map( ( item ) => item.parent )
		);
		const isNew = ( id: Y.ID ) =>
			id.clock >= ( transaction.beforeState.get( id.client ) ?? 0 );

		for ( const { root, blocks } of movedBlocks ) {
			for ( const moved of blocks ) {
				const isEdited =
					changedTypes.has( moved.attributes ) ||
					moved.texts.some( ( text ) =>
						changedTypes.has( text.ytext )
					);
				const live = isEdited
					? findLiveAttributes( root, moved )
					: undefined;

				for ( const text of moved.texts ) {
					const ytext = live?.get( text.attributeName );

					if (
						! ( ytext instanceof Y.Text ) ||
						! changedTypes.has( text.ytext )
					) {
						continue;
					}

					const base = readText( text.ytext, ( id ) =>
						Y.isDeleted( text.shown, id )
					);
					const theirs = readText(
						text.ytext,
						( id ) => Y.isDeleted( text.shown, id ) || isNew( id )
					);

					// When the deleted text was not kept, the new characters
					// cannot be placed.
					if ( base === text.value && theirs !== base ) {
						changes.push( () =>
							carryOverText( ytext, base, theirs )
						);
					}
				}

				// A value set by the peer, when the block that lives on still
				// has the value from before the move.
				moved.attributes._map.forEach( ( valueItem, attributeName ) => {
					const value =
						valueItem.content.getContent()[ valueItem.length - 1 ];

					if (
						live &&
						isNew( valueItem.id ) &&
						! ( value instanceof Y.AbstractType ) &&
						fastDeepEqual(
							live.get( attributeName ),
							moved.values.get( attributeName )
						)
					) {
						moved.values.set( attributeName, value );
						changes.push( () => live.set( attributeName, value ) );
					}
				} );
			}
		}

		new Set( movedBlocks.map( ( { parent } ) => parent ) ).forEach(
			( parent ) => {
				if ( transaction.changed.has( parent ) ) {
					changes.push( () =>
						removeEqualCopies(
							parent,
							movedBlocks.map( ( { clientId } ) => clientId )
						)
					);
				}
			}
		);
	}

	if ( 0 === changes.length ) {
		return;
	}

	const start = Y.getState( doc.store, doc.clientID );
	doc.transact(
		() => changes.forEach( ( change ) => change() ),
		LOCAL_REPAIR_ORIGIN
	);
	const end = Y.getState( doc.store, doc.clientID );

	// The undo manager has just added a step for this undo or redo. Make the
	// carried-over text part of it, so that the step after it (a redo, say)
	// removes that text again and restores the original instead. The undo
	// manager's listener runs first because the editor creates the undo
	// manager when it loads the entity, before any block is deleted.
	if ( origin instanceof Y.UndoManager && end > start ) {
		const stack = origin.undoing ? origin.redoStack : origin.undoStack;
		const stackItem = stack[ stack.length - 1 ];
		const carriedOver = Y.createDeleteSet();
		carriedOver.clients.set( doc.clientID, [
			{ clock: start, len: end - start },
		] );

		if ( stackItem ) {
			stackItem.insertions = Y.mergeDeleteSets( [
				stackItem.insertions,
				carriedOver,
			] );
		}
	}
}

/**
 * When two peers move the same block at the same moment, each inserts a copy.
 * Delete each later copy that is equal to the first, which every peer finds
 * the same way once it has both. Only equal copies are removed.
 *
 * @param yblocks   The blocks to check.
 * @param clientIds The clientIds of blocks this client moved.
 */
function removeEqualCopies( yblocks: YBlocks, clientIds: string[] ): void {
	// Compare whole blocks only for the copies, not on every change.
	const yblockList = yblocks.toArray();
	const firstIndexes = new Map< string, number >();
	// Each copy's index and the index of the first block with its clientId.
	const copies: Array< [ number, number ] > = [];

	yblockList.forEach( ( yblock, index ) => {
		const clientId =
			yblock instanceof Y.Map ? yblock.get( 'clientId' ) : undefined;
		const first =
			'string' === typeof clientId
				? firstIndexes.get( clientId )
				: undefined;

		if (
			'string' !== typeof clientId ||
			! clientIds.includes( clientId )
		) {
			return;
		}

		if ( undefined === first ) {
			firstIndexes.set( clientId, index );
		} else {
			copies.push( [ index, first ] );
		}
	} );

	for ( const [ index, firstIndex ] of copies.reverse() ) {
		const first = yblockList[ firstIndex ];
		const copy = yblockList[ index ];

		if ( fastDeepEqual( first.toJSON(), copy.toJSON() ) ) {
			// The peer that made the copy may still be typing into it. Keep
			// what it holds readable, as the undo manager does for a move,
			// and record it, so that those edits are carried over too.
			keepContent( copy );
			addMovedBlock( yblocks, copy, ( item ) => ! item.deleted );
			yblocks.delete( index, 1 );
		}
	}
}

// Keep a type's content from garbage collection once it is deleted.
function keepContent( type: Y.AbstractType< any > ): void {
	if ( type._item ) {
		type._item.keep = true;
	}

	const items = [ ...type._map.values() ];

	for ( let item = type._start; item; item = item.right ) {
		items.push( item );
	}

	for ( const item of items ) {
		item.keep = true;
		const content = item.content.getContent()[ 0 ];

		if ( content instanceof Y.AbstractType ) {
			keepContent( content );
		}
	}
}

/**
 * Compare a plain array element against a Y.Map element for equality.
 * Used by the left-right sweep diff in mergeYArray.
 *
 * @param newElement The plain object from the incoming array.
 * @param yElement   The Y.Map element from the existing Y.Array.
 * @return True if the elements are deeply equal.
 */
function areArrayElementsEqual(
	newElement: unknown,
	yElement: unknown
): boolean {
	if ( yElement instanceof Y.Map && isRecord( newElement ) ) {
		return fastDeepEqual( newElement, yElement.toJSON() );
	}

	return fastDeepEqual( newElement, yElement );
}

/**
 * Merge an incoming plain array into an existing Y.Array in-place.
 *
 * Uses a left-right sweep diff: equal elements are skipped from both
 * ends, then the middle section is updated, deleted, or inserted by
 * position. This preserves existing Y.Map/Y.Text objects for unchanged
 * elements, so concurrent edits to those elements are not lost.
 *
 * @param yArray         The existing Y.Array to update.
 * @param newValue       The new plain array to merge into the Y.Array.
 * @param schema         The attribute schema (must have `query`).
 * @param cursorPosition The local cursor position for rich-text delta merges.
 * @param cursorScope    The selected block attribute scope for rich-text cursor hints.
 */
function mergeYArray(
	yArray: Y.Array< unknown >,
	newValue: unknown[],
	schema: BlockAttributeSchema,
	cursorPosition: MergeCursorPosition,
	cursorScope: RichTextCursorScope
): void {
	if ( ! schema.query ) {
		return;
	}

	const query = schema.query;
	const numOfCommonEntries = Math.min( newValue.length, yArray.length );

	let left = 0;
	let right = 0;

	// Skip equal elements from left.
	for (
		;
		left < numOfCommonEntries &&
		areArrayElementsEqual( newValue[ left ], yArray.get( left ) );
		left++
	) {
		/* nop */
	}

	// Skip equal elements from right.
	for (
		;
		right < numOfCommonEntries - left &&
		areArrayElementsEqual(
			newValue[ newValue.length - right - 1 ],
			yArray.get( yArray.length - right - 1 )
		);
		right++
	) {
		/* nop */
	}

	// Updates: merge changed elements in-place.
	const numOfUpdatesNeeded = numOfCommonEntries - left - right;

	for ( let i = 0; i < numOfUpdatesNeeded; i++ ) {
		const currentElement = yArray.get( left + i );
		const newElement = newValue[ left + i ];

		if ( currentElement instanceof Y.Map && isRecord( newElement ) ) {
			mergeYMapValues(
				currentElement,
				newElement,
				query,
				cursorPosition,
				cursorScope
			);
		} else {
			// Element is the wrong type (e.g. partial migration) or the
			// incoming value is not an object. Rebuild the entire array.
			yArray.delete( 0, yArray.length );
			yArray.insert(
				0,
				newValue.map( ( item ) => createYMapFromQuery( query, item ) )
			);
			return;
		}
	}

	// Deletes.
	const numOfDeletionsNeeded = Math.max( 0, yArray.length - newValue.length );

	if ( numOfDeletionsNeeded > 0 ) {
		yArray.delete( left + numOfUpdatesNeeded, numOfDeletionsNeeded );
	}

	// Inserts.
	const numOfInsertionsNeeded = Math.max(
		0,
		newValue.length - yArray.length
	);

	if ( numOfInsertionsNeeded > 0 ) {
		const insertAt = left + numOfUpdatesNeeded;
		const itemsToInsert: Y.Map< unknown >[] = new Array(
			numOfInsertionsNeeded
		);

		for ( let i = 0; i < numOfInsertionsNeeded; i++ ) {
			itemsToInsert[ i ] = createYMapFromQuery(
				query,
				newValue[ insertAt + i ]
			);
		}

		yArray.insert( insertAt, itemsToInsert );
	}
}

/**
 * Merge a single value into a Y.Map entry, using the attribute schema to
 * decide how to merge.
 *
 * If the current value is already a matching Y.js type (Y.Text, Y.Array,
 * Y.Map), the update is merged in-place so concurrent edits are preserved.
 * Otherwise the value is replaced wholesale.
 *
 * @param schema         The attribute type definition for this value.
 * @param newVal         The new value to merge into the Y.Map entry.
 * @param yMap           The Y.Map that owns this entry.
 * @param key            The key of this entry in the Y.Map.
 * @param cursorPosition The cursor position for rich-text delta merges from the updated value.
 * @param cursorScope    Indicates a specific block and attribute associated with the editor;
 *                       determines whether the cursor should be updated based on the change.
 */
function mergeYValue(
	schema: BlockAttributeSchema | undefined,
	newVal: unknown,
	yMap: Y.Map< unknown >,
	key: string,
	cursorPosition: MergeCursorPosition,
	cursorScope: RichTextCursorScope
): void {
	const currentVal = yMap.get( key );
	if (
		schema?.type === 'rich-text' &&
		typeof newVal === 'string' &&
		currentVal instanceof Y.Text
	) {
		mergeRichTextUpdate(
			currentVal,
			newVal,
			resolveRichTextCursorPosition( cursorPosition, cursorScope, newVal )
		);
	} else if (
		schema?.type === 'array' &&
		schema.query &&
		Array.isArray( newVal ) &&
		currentVal instanceof Y.Array
	) {
		mergeYArray( currentVal, newVal, schema, cursorPosition, cursorScope );
	} else if (
		schema?.type === 'object' &&
		schema.query &&
		isRecord( newVal ) &&
		currentVal instanceof Y.Map
	) {
		mergeYMapValues(
			currentVal,
			newVal,
			schema.query,
			cursorPosition,
			cursorScope
		);
	} else {
		const newYValue = createYValueFromSchema( schema, newVal );

		// If createYValueFromSchema wrapped the value into a Y type, the
		// current value is the wrong type and needs upgrading. Otherwise,
		// only replace if the raw value actually changed.
		if ( newYValue !== newVal || ! fastDeepEqual( currentVal, newVal ) ) {
			yMap.set( key, newYValue );
		}
	}
}

/**
 * Merge an incoming plain object into an existing Y.Map in-place, using
 * the query schema to decide how each property should be merged.
 *
 * Properties present in the Y.Map but absent from `newObj` are deleted.
 *
 * @param yMap           The existing Y.Map to update.
 * @param newObj         The new plain object to merge into the Y.Map.
 * @param query          The query schema defining property types.
 * @param cursorPosition The local cursor position for rich-text delta merges.
 * @param cursorScope    The selected block attribute scope for rich-text cursor hints.
 */
function mergeYMapValues(
	yMap: Y.Map< unknown >,
	newObj: Record< string, unknown >,
	query: Record< string, BlockAttributeSchema >,
	cursorPosition: MergeCursorPosition,
	cursorScope: RichTextCursorScope
): void {
	for ( const [ key, newVal ] of Object.entries( newObj ) ) {
		mergeYValue(
			query[ key ],
			newVal,
			yMap,
			key,
			cursorPosition,
			cursorScope
		);
	}

	// Delete properties absent from the incoming object.
	for ( const key of yMap.keys() ) {
		if ( ! Object.hasOwn( newObj, key ) ) {
			yMap.delete( key );
		}
	}
}

/**
 * Update a single attribute on a Yjs block attributes map (currentAttributes).
 *
 * @param blockName         The block type name, e.g. 'core/paragraph'.
 * @param clientId          The local clientId for the block being merged.
 * @param attributeName     The name of the attribute to update, e.g. 'content'.
 * @param attributeValue    The new value for the attribute.
 * @param currentAttributes The Y.Map holding the block's current attributes.
 * @param newCursorPosition The cursor position for rich-text delta merges from the updated value.
 *                          Notably, this may not correspond to the attribute being edited and is
 *                          used to determine if any cursors need shifting in response to the change.
 */
function updateYBlockAttribute(
	blockName: string,
	clientId: string | undefined,
	attributeName: string,
	attributeValue: unknown,
	currentAttributes: YBlockAttributes,
	newCursorPosition: MergeCursorPosition
): void {
	const schema = getBlockAttributeSchema( blockName, attributeName );

	/*
	 * @todo There is a slight discrepancy between the attribute name and key, which might
	 *       show up when working with multiline RichText instances (of which there are no
	 *       more within Core). For those instances, a cursor might never be updated in
	 *       response to changes because its `attributeKey` won’t match any of the block’s
	 *       attribute names, and since updating this attribute is based on the block names,
	 *       no suitable key for the cursor scope will be created. To fix, the updating code
	 *       would need to parse multiline attributes and infer the `attributeKey` being updated.
	 */
	mergeYValue(
		schema,
		attributeValue,
		currentAttributes,
		attributeName,
		newCursorPosition,
		{ attributeKey: attributeName, clientId }
	);
}

/**
 * References the specific block and attribute associated with a RichText component.
 *
 * This is used to associate a cursor with the attribute it’s editing.
 *
 * @see WPBlockSelection
 */
interface RichTextCursorScope {
	attributeKey: string;
	clientId: string | undefined;
}

interface DeltaWithOps {
	ops: Parameters< Y.Text[ 'applyDelta' ] >[ 0 ];
}

/**
 * When the provided cursor falls within the given block and attribute’s scope,
 * returns an index into the RichText’s serialized HTML where the cursor falls.
 *
 * The cursor scope constrains resolution to ensure that indices are only reported
 * when a cursor falls within the block and attribute being updated, since the
 * attributes being updated may not always be the ones where a cursor presently falls.
 *
 * Returned index measures JS string lengths, thus is counted in UTF-16 code units
 * and contains the syntax characters making up HTML tags, comments, character
 * references, and other non-plaintext content.
 *
 * @param cursorPosition Description of the cursor in the new value.
 * @param cursorScope    Cursors should only be updated if they fall within this
 *                       specific block and attribute.
 * @param updatedValue   New RichText value potentially containing cursor.
 * @return String length into serialized HTML for RichText instance where cursor falls.
 */
function resolveRichTextCursorPosition(
	cursorPosition: MergeCursorPosition,
	cursorScope: RichTextCursorScope,
	updatedValue: string
): HtmlStringIndex | null {
	return cursorPosition &&
		cursorPosition.clientId === cursorScope.clientId &&
		cursorPosition.attributeKey === cursorScope.attributeKey &&
		'number' === typeof cursorPosition.offset &&
		Number.isInteger( cursorPosition.offset )
		? richTextOffsetToHtmlIndex(
				updatedValue,
				asRichTextOffset( cursorPosition.offset )
			)
		: null;
}

// What is cached for each block type.
interface CachedBlockAttributeSchema {
	// The type definition of each attribute, by attribute name.
	attributes: Map< string, BlockAttributeSchema >;

	// The lists of unique items that the block type declares.
	uniqueLists: UniqueList[];
}

// Cached block attribute types, populated once from getBlockTypes().
let cachedBlockAttributeSchemas:
	Map< string, CachedBlockAttributeSchema > | undefined;

/**
 * Get the cached attribute definitions of a block type. The definitions of
 * all block types are read once, the first time this is called.
 *
 * @param blockName The name of the block, e.g. 'core/paragraph'.
 * @return The cached definitions. Undefined when the block type is not registered.
 */
function getCachedBlockAttributeSchema(
	blockName: string
): CachedBlockAttributeSchema | undefined {
	if ( ! cachedBlockAttributeSchemas ) {
		const schemas = new Map< string, CachedBlockAttributeSchema >();

		for ( const blockType of getBlockTypes() as BlockType[] ) {
			const attributes = blockType.attributes ?? {};

			schemas.set( blockType.name, {
				attributes: new Map< string, BlockAttributeSchema >(
					Object.entries( attributes ).map(
						( [ name, definition ] ) => {
							const { role, type, query } = definition;
							return [ name, { role, type, query } ];
						}
					)
				),
				uniqueLists: findUniqueLists( attributes ),
			} );
		}

		cachedBlockAttributeSchemas = schemas;
	}

	return cachedBlockAttributeSchemas.get( blockName );
}

/**
 * Get the attribute type definition for a block attribute.
 *
 * @param blockName     The name of the block, e.g. 'core/paragraph'.
 * @param attributeName The name of the attribute, e.g. 'content'.
 * @return The type definition of the attribute.
 */
function getBlockAttributeSchema(
	blockName: string,
	attributeName: string
): BlockAttributeSchema | undefined {
	return getCachedBlockAttributeSchema( blockName )?.attributes.get(
		attributeName
	);
}

/**
 * Get the lists of unique items that a block type declares in its attributes.
 *
 * @param blockName The name of the block, e.g. 'core/paragraph'.
 * @return The lists of unique items. Empty when the block type has none.
 */
function getBlockUniqueLists( blockName: string ): UniqueList[] {
	return getCachedBlockAttributeSchema( blockName )?.uniqueLists ?? [];
}

/**
 * Check if an attribute value is the expected type.
 *
 * @param blockName      The name of the block, e.g. 'core/paragraph'.
 * @param attributeName  The name of the attribute, e.g. 'content'.
 * @param attributeValue The current attribute value.
 * @return True if the attribute type is expected, false otherwise.
 */
function isExpectedAttributeType(
	blockName: string,
	attributeName: string,
	attributeValue: unknown
): boolean {
	const schema = getBlockAttributeSchema( blockName, attributeName );

	if ( schema?.type === 'rich-text' ) {
		return attributeValue instanceof Y.Text;
	}

	if ( schema?.type === 'string' ) {
		return typeof attributeValue === 'string';
	}

	if ( schema?.type === 'array' && schema.query ) {
		return attributeValue instanceof Y.Array;
	}

	if ( schema?.type === 'object' && schema.query ) {
		return attributeValue instanceof Y.Map;
	}

	return true;
}

/**
 * Given a block name and attribute key, return true if the attribute is local
 * and should not be synced.
 *
 * @param blockName     The name of the block, e.g. 'core/image'.
 * @param attributeName The name of the attribute to check, e.g. 'blob'.
 * @return True if the attribute is local, false otherwise.
 */
function isLocalAttribute( blockName: string, attributeName: string ): boolean {
	return (
		'local' === getBlockAttributeSchema( blockName, attributeName )?.role
	);
}

let localDoc: Y.Doc;

/**
 * Given a Y.Text object and an updated string value, diff the new value and
 * apply the delta to the Y.Text.
 *
 * @param blockYText      The Y.Text to update.
 * @param updatedValue    The updated value.
 * @param htmlCursorIndex The cursor index in the updated HTML string.
 */
export function mergeRichTextUpdate(
	blockYText: Y.Text,
	updatedValue: string,
	htmlCursorIndex: HtmlStringIndex | null = null
): void {
	// Gutenberg does not use Yjs shared types natively, so we can only subscribe
	// to changes from store and apply them to Yjs types that we create and
	// manage. Crucially, for rich-text attributes, we do not receive granular
	// string updates; we get the new full string value on each change, even when
	// only a single character changed.
	//
	// The code below allows us to compute a delta between the current and new
	// value, then apply it to the Y.Text.

	const currentValueAsDelta = new Delta( blockYText.toDelta() );
	const updatedValueAsDelta = new Delta( [ { insert: updatedValue } ] );
	const diffOptions = {
		tokenizer: tokenizeHtml,
		splitToken: splitHtmlTag,
	};
	const deltaDiff = currentValueAsDelta.diffWithCursor(
		updatedValueAsDelta,
		htmlCursorIndex,
		diffOptions
	);

	/**
	 * When there is no cursor involved, or when the diff is able to shuffle properly
	 * around the cursor then apply that already-computed diff.
	 *
	 * However, `diffWithCursor()` currently fails in certain cases, producing corrupted
	 * output. In these cases, fall back to the raw diff as that will apply cleanly,
	 * even if it provides a less meaningful diff.
	 *
	 * @see Delta.diffWithCursor()
	 */
	const safeDiff =
		htmlCursorIndex === null ||
		isDeltaVerificationMatch( blockYText, deltaDiff, updatedValue )
			? deltaDiff
			: currentValueAsDelta.diff( updatedValueAsDelta, diffOptions );

	blockYText.applyDelta( safeDiff.ops );
}

/**
 * Verify that applying a delta to an existing Y.Text object produces the expected
 * output string.
 *
 * A stale, mis-scoped, or corrupted Delta will mutate a text value to the wrong
 * output string. This function applies the given Delta and indicates whether it
 * produces the given expected output string value.
 *
 * @param blockYText    The current Y.Text before applying the candidate delta.
 * @param delta         The candidate delta.
 * @param expectedValue The exact string expected after applying the delta.
 * @return Whether the candidate delta produces the expected value.
 */
function isDeltaVerificationMatch(
	blockYText: Y.Text,
	delta: DeltaWithOps,
	expectedValue: string
): boolean {
	if ( ! localDoc ) {
		// Y.Text must be attached to a Y.Doc to be able to do operations on it.
		// Create a temporary Y.Text attached to a local Y.Doc for delta computation.
		// This is an optimization to avoid creating a new Y.Doc on every update.
		localDoc = new Y.Doc();
	}

	const verificationYText = localDoc.getText( 'verification-text' );

	// Because this is global, it must be cleared before using.
	verificationYText.delete( 0, verificationYText.length );
	verificationYText.insert( 0, blockYText.toString() );
	verificationYText.applyDelta( delta.ops );

	return verificationYText.toString() === expectedValue;
}
