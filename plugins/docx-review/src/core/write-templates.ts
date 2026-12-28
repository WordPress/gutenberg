/**
 * The parts of a new package, for a post that did not come from a file, and
 * the parts and definitions added to a file that lacks them.
 */

export const NS = {
	w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
	r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
	wp: 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
	a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
	pic: 'http://schemas.openxmlformats.org/drawingml/2006/picture',
	w14: 'http://schemas.microsoft.com/office/word/2010/wordml',
	w15: 'http://schemas.microsoft.com/office/word/2012/wordml',
	w16cid: 'http://schemas.microsoft.com/office/word/2016/wordml/cid',
	mc: 'http://schemas.openxmlformats.org/markup-compatibility/2006',
};

const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const REL =
	'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const WML = 'application/vnd.openxmlformats-officedocument.wordprocessingml';

/** Relationship type and content type of the parts the writer may add. */
export const PART_TYPES = {
	styles: { rel: `${ REL }/styles`, type: `${ WML }.styles+xml` },
	settings: { rel: `${ REL }/settings`, type: `${ WML }.settings+xml` },
	numbering: { rel: `${ REL }/numbering`, type: `${ WML }.numbering+xml` },
	footnotes: { rel: `${ REL }/footnotes`, type: `${ WML }.footnotes+xml` },
	comments: { rel: `${ REL }/comments`, type: `${ WML }.comments+xml` },
	commentsExtended: {
		rel: 'http://schemas.microsoft.com/office/2011/relationships/commentsExtended',
		type: `${ WML }.commentsExtended+xml`,
	},
	commentsIds: {
		rel: 'http://schemas.microsoft.com/office/2016/09/relationships/commentsIds',
		type: `${ WML }.commentsIds+xml`,
	},
	people: {
		rel: 'http://schemas.microsoft.com/office/2011/relationships/people',
		type: `${ WML }.people+xml`,
	},
} as const;

export type PartKind = keyof typeof PART_TYPES;

export const REL_IMAGE = `${ REL }/image`;
export const REL_HYPERLINK = `${ REL }/hyperlink`;

const HEADING_SIZES = [ 32, 26, 24, 22, 22, 22 ];

/**
 * Definition of a heading style.
 *
 * @param level 1–6.
 * @return A `w:style` element without `w:basedOn`, so that it fits any file.
 */
export function headingStyle( level: number ): string {
	const size = HEADING_SIZES[ level - 1 ];
	return `<w:style w:type="paragraph" w:styleId="Heading${ level }"><w:name w:val="heading ${ level }"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="${
		level - 1
	}"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="${ size }"/><w:szCs w:val="${ size }"/></w:rPr></w:style>`;
}

/** Styles added to a document that lacks them. */
export const EXTRA_STYLES: Record< string, string > = {
	Caption:
		'<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/><w:uiPriority w:val="35"/><w:unhideWhenUsed/><w:qFormat/><w:pPr><w:spacing w:after="200"/></w:pPr><w:rPr><w:i/><w:iCs/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr></w:style>',
	Quote: '<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:uiPriority w:val="29"/><w:qFormat/><w:pPr><w:spacing w:before="200"/><w:ind w:left="864" w:right="864"/></w:pPr><w:rPr><w:i/><w:iCs/></w:rPr></w:style>',
	FootnoteText:
		'<w:style w:type="paragraph" w:styleId="FootnoteText"><w:name w:val="footnote text"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>',
	FootnoteReference:
		'<w:style w:type="character" w:styleId="FootnoteReference"><w:name w:val="footnote reference"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>',
};

const STYLES = `<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Times New Roman"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>${ [
	1, 2, 3, 4, 5, 6,
]
	.map( headingStyle )
	.join( '' ) }`;

const ROOT_NS = `xmlns:w="${ NS.w }" xmlns:r="${ NS.r }" xmlns:w14="${ NS.w14 }" xmlns:mc="${ NS.mc }" mc:Ignorable="w14"`;

/** Empty versions of the parts, created when first needed. */
export const EMPTY_PARTS: Record< PartKind, string > = {
	styles: `${ XML_HEADER }<w:styles xmlns:w="${ NS.w }">${ STYLES }</w:styles>`,
	settings: `${ XML_HEADER }<w:settings xmlns:w="${ NS.w }"><w:zoom w:percent="100"/><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
	numbering: `${ XML_HEADER }<w:numbering xmlns:w="${ NS.w }"></w:numbering>`,
	footnotes: `${ XML_HEADER }<w:footnotes ${ ROOT_NS }><w:footnote w:type="separator" w:id="-1"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:continuationSeparator/></w:r></w:p></w:footnote></w:footnotes>`,
	comments: `${ XML_HEADER }<w:comments ${ ROOT_NS }></w:comments>`,
	commentsExtended: `${ XML_HEADER }<w15:commentsEx xmlns:w15="${ NS.w15 }" xmlns:mc="${ NS.mc }" mc:Ignorable="w15"></w15:commentsEx>`,
	commentsIds: `${ XML_HEADER }<w16cid:commentsIds xmlns:w16cid="${ NS.w16cid }" xmlns:mc="${ NS.mc }" mc:Ignorable="w16cid"></w16cid:commentsIds>`,
	people: `${ XML_HEADER }<w15:people xmlns:w15="${ NS.w15 }" xmlns:mc="${ NS.mc }" mc:Ignorable="w15"></w15:people>`,
};

/**
 * A numbering definition with nine levels.
 *
 * @param id      `w:abstractNumId`.
 * @param ordered Numbers or bullets.
 * @return A `w:abstractNum` element.
 */
export function abstractNumbering( id: number, ordered: boolean ): string {
	const formats = [ 'decimal', 'lowerLetter', 'lowerRoman' ];
	const bullets = [ '•', '◦', '▪' ];
	let levels = '';
	for ( let i = 0; i < 9; i++ ) {
		levels += `<w:lvl w:ilvl="${ i }"><w:start w:val="1"/><w:numFmt w:val="${
			ordered ? formats[ i % 3 ] : 'bullet'
		}"/><w:lvlText w:val="${
			ordered ? `%${ i + 1 }.` : bullets[ i % 3 ]
		}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${
			720 * ( i + 1 )
		}" w:hanging="360"/></w:pPr></w:lvl>`;
	}
	return `<w:abstractNum w:abstractNumId="${ id }"><w:multiLevelType w:val="hybridMultilevel"/>${ levels }</w:abstractNum>`;
}

/** Every part of an empty document, by name. */
export function newPackage(): Record< string, string > {
	return {
		'[Content_Types].xml': `${ XML_HEADER }<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${ WML }.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${ PART_TYPES.styles.type }"/><Override PartName="/word/settings.xml" ContentType="${ PART_TYPES.settings.type }"/></Types>`,
		'_rels/.rels': `${ XML_HEADER }<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${ REL }/officeDocument" Target="word/document.xml"/></Relationships>`,
		'word/_rels/document.xml.rels': `${ XML_HEADER }<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${ PART_TYPES.styles.rel }" Target="styles.xml"/><Relationship Id="rId2" Type="${ PART_TYPES.settings.rel }" Target="settings.xml"/></Relationships>`,
		'word/document.xml': `${ XML_HEADER }<w:document ${ ROOT_NS }><w:body><w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`,
		'word/styles.xml': EMPTY_PARTS.styles,
		'word/settings.xml': EMPTY_PARTS.settings,
	};
}
