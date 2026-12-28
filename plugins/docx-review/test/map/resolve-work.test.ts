import { strict as assert } from 'node:assert';
import { Session } from 'node:inspector/promises';
// The core has no build step, so its tests run in Node alone.
import { after, before, describe, it } from 'node:test';
import { resolveAll } from '../../src/core/resolve.ts';
import { toWordPress } from '../../src/core/to-wordpress.ts';
import type { Change, DocBlock, Inline } from '../../src/core/types.ts';
import { change, doc, item, paragraph, table, text } from './fixtures.ts';

/*
 * How often each piece of the converter's code runs, counted by the engine.
 * Unlike time, it hardly depends on the machine. The engine sometimes counts
 * more pieces for the same work, so the lowest of a few counts is used.
 */
const session = new Session();

async function workOf( run: () => void ): Promise< number > {
	// The first result starts the count again.
	await session.post( 'Profiler.takePreciseCoverage' );
	run();
	const { result } = await session.post( 'Profiler.takePreciseCoverage' );
	return result
		.filter( ( { url } ) => url.includes( '/src/core/' ) )
		.flatMap( ( { functions } ) => functions )
		.flatMap( ( { ranges } ) => ranges )
		.reduce( ( sum, { count } ) => sum + count, 0 );
}

const ids = ( count: number ) =>
	Array.from( { length: count }, ( _, index ) => `r${ index + 1 }` );

const DOCUMENTS: Record< string, ( id: string[] ) => DocBlock[] > = {
	paragraphs: ( id ) =>
		id.map( ( name ) => paragraph( [ 'kept ', text( 'new', [ name ] ) ] ) ),
	'added paragraphs': ( id ) =>
		id.flatMap( ( name ) => [
			paragraph( [ text( 'new', [ name ] ) ], { mark: [ name ] } ),
			paragraph( [ 'kept' ] ),
		] ),
	'one long paragraph': ( id ) => [
		paragraph(
			id.flatMap( ( name ): Array< string | Inline > => [
				'kept ',
				text( 'new ', [ name ] ),
			] )
		),
	],
	'one long list': ( id ) =>
		id.flatMap( ( name ) => [
			item( 0, [ 'kept' ] ),
			item( 0, [ text( 'new', [ name ] ) ], { mark: [ name ] } ),
		] ),
	'table rows': ( id ) => [
		table( [
			{ cells: [ 'kept', 'kept' ] },
			...id.map( ( name ) => ( {
				cells: [ [ text( 'a', [ name ] ) ], [ text( 'b', [ name ] ) ] ],
				changes: [ name ],
			} ) ),
		] ),
	],
};

describe( 'the work of deciding many suggestions', () => {
	before( async () => {
		session.connect();
		await session.post( 'Profiler.enable' );
		await session.post( 'Profiler.startPreciseCoverage', {
			callCount: true,
			detailed: true,
		} );
	} );
	after( () => session.disconnect() );

	for ( const [ name, blocksOf ] of Object.entries( DOCUMENTS ) ) {
		for ( const decision of [ 'accept', 'reject' ] as const ) {
			it( `grows with their number: ${ name }, ${ decision }`, async () => {
				const measure = async ( count: number ) => {
					const names = ids( count );
					const imported = toWordPress(
						doc(
							blocksOf( names ),
							names.map(
								// Changes of one time would be one suggestion.
								( id, index ): Change => ( {
									...change( id, 'insert' ),
									date: new Date(
										index * 1000
									).toISOString(),
								} )
							)
						)
					);
					assert.equal( imported.notes.length, count );
					const counts: number[] = [];
					for ( let run = 0; run < 3; run++ ) {
						counts.push(
							await workOf( () =>
								resolveAll( imported, decision )
							)
						);
					}
					return Math.min( ...counts );
				};
				const small = await measure( 100 );
				const large = await measure( 400 );
				// Four times the suggestions: 4 when linear, 16 when not.
				assert.ok(
					large / small < 5,
					`${ small } for 100, ${ large } for 400`
				);
			} );
		}
	}
} );
