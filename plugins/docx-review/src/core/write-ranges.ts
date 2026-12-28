/** Ranges whose two ends stand in different places of the document. */
import { attr, descendants } from './xml.ts';
import type { XmlElement } from './xml.ts';
import { applySplices, rootOf } from './write-package.ts';
import type { Splice } from './write-package.ts';

const RANGE =
	/^w:(bookmark|commentRange|perm|moveFromRange|moveToRange|customXml\w+Range)(Start|End)$/;

/**
 * Removes the ends of ranges that lost their other end or were copied by an
 * edit. What the original had wrong already stays as it is.
 *
 * @param source    The new document.
 * @param original  The document it was made from.
 * @param isDeleted Whether a comment is gone.
 * @return The document with paired ranges.
 */
export function repairRanges(
	source: string,
	original: string,
	isDeleted: ( comment: string ) => boolean
): string {
	if ( source === original ) {
		return source;
	}
	const collect = ( xml: string ) => {
		const ranges = new Map<
			string,
			{ start: XmlElement[]; end: XmlElement[] }
		>();
		for ( const element of descendants( rootOf( xml ) ) ) {
			const [ , name, end ] = RANGE.exec( element.tag ) ?? [];
			if ( ! name ) {
				continue;
			}
			const key = `${ name } ${ attr( element, 'w:id' ) }`;
			if ( ! ranges.has( key ) ) {
				ranges.set( key, { start: [], end: [] } );
			}
			ranges
				.get( key )!
				[ end === 'Start' ? 'start' : 'end' ].push( element );
		}
		return ranges;
	};
	const before = collect( original );
	const splices: Splice[] = [];
	const remove = ( { start, end }: XmlElement ) =>
		splices.push( { start, end, text: '' } );
	for ( const [ key, { start, end } ] of collect( source ) ) {
		const old = before.get( key );
		if (
			key.startsWith( 'commentRange ' ) &&
			isDeleted( key.slice( 'commentRange '.length ) )
		) {
			continue;
		}
		const allowed = {
			start: Math.max( old?.start.length ?? 0, 1 ),
			end: Math.max( old?.end.length ?? 0, 1 ),
		};
		start.splice( allowed.start ).forEach( remove );
		end.splice( allowed.end ).forEach( remove );
		const wasPaired = ! old || old.start.length === old.end.length;
		const isBroken =
			start.length !== end.length ||
			( start.length === 1 && start[ 0 ].start > end[ 0 ].start );
		if (
			key.startsWith( 'bookmark ' ) &&
			old?.start.length === 1 &&
			old.end.length === 1 &&
			isBroken
		) {
			// What links to it still finds the end that is left.
			const textOf = ( { src, start: from, end: to }: XmlElement ) =>
				src.slice( from, to );
			if ( start.length ) {
				end.forEach( remove );
				splices.push( {
					start: start[ 0 ].end,
					end: start[ 0 ].end,
					text: textOf( old.end[ 0 ] ),
				} );
			} else {
				splices.push( {
					start: end[ 0 ].start,
					end: end[ 0 ].start,
					text: textOf( old.start[ 0 ] ),
				} );
			}
		} else if ( wasPaired && start.length !== end.length ) {
			[ ...start, ...end ].forEach( remove );
		} else if (
			wasPaired &&
			start.length === 1 &&
			start[ 0 ].start > end[ 0 ].start
		) {
			[ ...start, ...end ].forEach( remove );
		}
	}
	return applySplices( source, splices );
}
