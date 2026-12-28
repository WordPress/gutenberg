/** Builds small Word files in memory. */
import { strToU8, zipSync } from 'fflate';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NAMESPACES = `xmlns:w="${ W }" xmlns:r="${ R }" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"`;

export const BY = 'w:author="Ann" w:date="2024-01-01T00:00:00Z"';

export function buildDocx( {
	body,
	parts = {},
	relationships = '',
}: {
	body: string;
	/** Content of `word/<name>.xml`, without the root element. */
	parts?: Record< string, string >;
	relationships?: string;
} ): Uint8Array {
	const roots: Record< string, string > = {
		commentsExtended: 'w15:commentsEx',
	};
	const files: Record< string, Uint8Array > = {
		'[Content_Types].xml': strToU8(
			'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/></Types>'
		),
		'_rels/.rels': strToU8(
			`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${ R }/officeDocument" Target="word/document.xml"/></Relationships>`
		),
		'word/document.xml': strToU8(
			`<w:document ${ NAMESPACES }><w:body>${ body }</w:body></w:document>`
		),
		'word/_rels/document.xml.rels': strToU8(
			`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${ relationships }</Relationships>`
		),
	};
	for ( const [ name, content ] of Object.entries( parts ) ) {
		const root = roots[ name ] ?? `w:${ name }`;
		files[ `word/${ name }.xml` ] = strToU8(
			`<${ root } ${ NAMESPACES }>${ content }</${ root }>`
		);
	}
	return zipSync( files );
}

export const run = ( text: string, properties = '' ) =>
	`<w:r><w:rPr>${ properties }</w:rPr><w:t xml:space="preserve">${ text }</w:t></w:r>`;
export const paragraph = ( content: string, properties = '' ) =>
	`<w:p><w:pPr>${ properties }</w:pPr>${ content }</w:p>`;
let ids = 0;
export const revision = ( name: string, content: string, by = BY ) =>
	`<w:${ name } w:id="${ ++ids }" ${ by }>${ content }</w:${ name }>`;
export const mark = ( name: string ) =>
	`<w:rPr><w:${ name } w:id="${ ++ids }" ${ BY }/></w:rPr>`;
export const fieldChar = ( type: string ) =>
	`<w:r><w:fldChar w:fldCharType="${ type }"/></w:r>`;
export const field = ( code: string, result: string ) =>
	`${ fieldChar( 'begin' ) }<w:r><w:instrText xml:space="preserve"> ${ code } </w:instrText></w:r>${ fieldChar( 'separate' ) }${ result }${ fieldChar( 'end' ) }`;
