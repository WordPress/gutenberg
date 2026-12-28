/**
 * Makes documents with chains of paragraphs that two people split, merged,
 * moved and formatted. Every case follows from its number.
 */
import { buildDocx } from '../read/build.ts';
import { randomOf } from './overlap.ts';

export function chainCase( seed: number ): {
	name: string;
	bytes: Uint8Array;
} {
	const pick = randomOf( seed );
	let ids = 100;
	let letter = 0;
	const by = ( author: string ) =>
		`w:id="${ ++ids }" w:author="${ author }" w:date="2024-01-0${
			author === 'Ann' ? 1 : 2
		}T00:00:00Z"`;
	const author = () => ( pick( 2 ) ? 'Ann' : 'Ben' );
	const word = () => {
		const at = letter++ % 26;
		return String.fromCharCode( 97 + at ).repeat( 3 ) + ' ';
	};
	const name: string[] = [];
	const text = ( tag = 't', properties = '' ) =>
		`<w:r><w:rPr>${ properties }</w:rPr><w:${ tag } xml:space="preserve">${ word() }</w:${ tag }></w:r>`;
	const piece = () => {
		const who = author();
		const how = pick( 9 );
		switch ( how ) {
			case 0:
			case 1:
				name.push( `+${ who[ 0 ] }` );
				return `<w:ins ${ by( who ) }>${ text() }</w:ins>`;
			case 2:
			case 3:
				name.push( `-${ who[ 0 ] }` );
				return `<w:del ${ by( who ) }>${ text( 'delText' ) }</w:del>`;
			case 4: {
				// Not every format is one the post can show.
				const format = pick( 2 ) ? '<w:b/>' : '<w:sz w:val="40"/>';
				name.push( `~${ who[ 0 ] }` );
				return text(
					't',
					`${ format }<w:rPrChange ${ by(
						who
					) }><w:rPr/></w:rPrChange>`
				);
			}
			default:
				name.push( '.' );
				return text();
		}
	};
	const HEADING = '<w:pStyle w:val="Heading1"/>';
	const mark = () => {
		const who = author();
		const how = pick( 6 );
		const style = pick( 6 ) ? '' : HEADING;
		const changed = pick( 8 )
			? ''
			: `<w:pPrChange ${ by( who ) }><w:pPr>${
					style ? '' : HEADING
				}</w:pPr></w:pPrChange>`;
		const change = how < 4 ? [ 'ins', 'del' ][ how % 2 ] : '';
		name.push(
			`${ style && 'h' }${ changed && 'f' }${
				change ? `${ change[ 0 ] }${ who[ 0 ] }` : ''
			}/`
		);
		return `<w:pPr>${ style }${
			change && `<w:rPr><w:${ change } ${ by( who ) }/></w:rPr>`
		}${ changed }</w:pPr>`;
	};
	const paragraphs = Array.from( { length: 3 + pick( 4 ) }, () => {
		const properties = mark();
		const content = Array.from( { length: pick( 4 ) }, piece ).join( '' );
		return `<w:p>${ properties }${ content }</w:p>`;
	} );
	if ( ! pick( 3 ) ) {
		// A whole paragraph or some words go elsewhere.
		const who = author();
		const words = word();
		const whole = pick( 2 );
		const at = [ pick( paragraphs.length ), pick( paragraphs.length ) ];
		( [ 'From', 'To' ] as const ).forEach( ( side, i ) => {
			const range = ++ids;
			const moved = `<w:move${ side }RangeStart w:id="${ range }" w:name="m1" w:author="${ who }"/><w:move${ side } ${ by(
				who
			) }><w:r><w:t xml:space="preserve">${ words }</w:t></w:r></w:move${ side }><w:move${ side }RangeEnd w:id="${ range }"/>`;
			const place = at[ i ];
			if ( whole ) {
				paragraphs[ place ] +=
					`<w:p><w:pPr><w:rPr><w:move${ side } ${ by(
						who
					) }/></w:rPr></w:pPr>${ moved }</w:p>`;
			} else {
				paragraphs[ place ] = paragraphs[ place ].replace(
					/<\/w:p>/,
					`${ moved }</w:p>`
				);
			}
		} );
		name.push( `move ${ at.join( '>' ) }` );
	}
	paragraphs.push( `<w:p>${ text() }</w:p>` );
	return {
		name: `${ seed } ${ name.join( '' ) }`,
		bytes: buildDocx( {
			body: paragraphs.join( '' ),
			parts: {
				styles: '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style>',
			},
		} ),
	};
}
