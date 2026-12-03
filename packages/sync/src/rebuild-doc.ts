import * as Y from 'yjs';
import {
	CRDT_RECORD_MAP_KEY,
	CRDT_STATE_MAP_GENERATION_ID_KEY as GENERATION_ID_KEY,
	CRDT_STATE_MAP_GENERATION_KEY as GENERATION_KEY,
	CRDT_STATE_MAP_KEY,
} from './config';
import type { CRDTDoc } from './types';

/**
 * Copy a value into types that belong to no document.
 *
 * @param value A value read from a document.
 */
function copyValue( value: unknown ): unknown {
	if ( value instanceof Y.Map ) {
		return new Y.Map(
			Array.from( value.entries(), ( [ key, child ] ) => [
				key,
				copyValue( child ),
			] )
		);
	}

	if ( value instanceof Y.Array ) {
		return Y.Array.from( value.toArray().map( copyValue ) as any[] );
	}

	// `Y.XmlText` extends `Y.Text`, and this copy would lose its type.
	if ( value instanceof Y.Text && ! ( value instanceof Y.XmlText ) ) {
		const text = new Y.Text();
		text.applyDelta( value.toDelta() );
		return text;
	}

	if ( value instanceof Y.AbstractType || value instanceof Y.Doc ) {
		throw new Error( 'Cannot rebuild a document with this type' );
	}

	return value;
}

/**
 * Write the current content of a document into a new document, which has no
 * tombstones and none of the earlier client IDs. The two documents must never
 * be synced with each other, because Yjs would keep the content of both.
 *
 * @param ydoc The document to copy.
 * @return The new document, encoded as a V2 update.
 */
export function rebuildCrdtDoc( ydoc: CRDTDoc ): Uint8Array {
	const rootKeys = [ CRDT_RECORD_MAP_KEY, CRDT_STATE_MAP_KEY ];
	const unknownKey = Array.from( ydoc.share.keys() ).find(
		( key ) => ! rootKeys.includes( key )
	);

	if ( unknownKey ) {
		throw new Error(
			`Cannot rebuild a document with root "${ unknownKey }"`
		);
	}

	const target = new Y.Doc();

	target.transact( () => {
		for ( const rootKey of rootKeys ) {
			const targetMap = target.getMap( rootKey );
			ydoc.getMap( rootKey ).forEach( ( value, key ) => {
				targetMap.set( key, copyValue( value ) );
			} );
		}

		const generation = ydoc
			.getMap( CRDT_STATE_MAP_KEY )
			.get( GENERATION_KEY );
		const state = target.getMap( CRDT_STATE_MAP_KEY );
		state.set(
			GENERATION_KEY,
			( 'number' === typeof generation ? generation : 0 ) + 1
		);
		// From 1 to 2^32 - 1. 0 stands for a document never rebuilt.
		state.set(
			GENERATION_ID_KEY,
			Math.floor( Math.random() * 0xfffffffe ) + 1
		);
	} );

	const update = Y.encodeStateAsUpdateV2( target );
	target.destroy();

	return update;
}
