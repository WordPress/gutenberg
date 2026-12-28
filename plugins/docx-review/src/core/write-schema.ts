/**
 * The child orders WordprocessingML prescribes (ECMA-376, transitional). Word
 * refuses or repairs a file that breaks them.
 */

const list = ( names: string ) => names.trim().split( /\s+/ );

export const CHILD_ORDER: Record< string, string[] > = {
	pPr: list( `pStyle keepNext keepLines pageBreakBefore framePr widowControl
		numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku
		wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi
		adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents
		suppressOverlap jc textDirection textAlignment textboxTightWrap
		outlineLvl divId cnfStyle rPr sectPr pPrChange` ),
	rPr: list( `ins del moveFrom moveTo rStyle rFonts b bCs i iCs caps
		smallCaps strike dstrike outline shadow emboss imprint noProof
		snapToGrid vanish webHidden color spacing w kern position sz szCs
		highlight u effect bdr shd fitText vertAlign rtl cs em lang
		eastAsianLayout specVanish oMath rPrChange` ),
	tblPr: list( `tblStyle tblpPr tblOverlap bidiVisual tblStyleRowBandSize
		tblStyleColBandSize tblW jc tblCellSpacing tblInd tblBorders shd
		tblLayout tblCellMar tblLook tblCaption tblDescription tblPrChange` ),
	tcPr: list( `cnfStyle tcW gridSpan hMerge vMerge tcBorders shd noWrap
		tcMar textDirection tcFitText vAlign hideMark headers cellIns cellDel
		cellMerge tcPrChange` ),
	numPr: list( 'ilvl numId numberingChange ins' ),
};

/** `w:trPr` takes its properties in any order, then these. */
const TRPR_TAIL = [ 'ins', 'del', 'trPrChange' ];

/**
 * Position of a child among its siblings; unknown names (extensions) keep the
 * place they have.
 *
 * @param parent Local name of the parent.
 * @param child  Local name of the child.
 * @return Rank, or -1 when the schema does not list the child.
 */
export function childRank( parent: string, child: string ): number {
	if ( parent === 'trPr' ) {
		return TRPR_TAIL.indexOf( child ) + 1;
	}
	return CHILD_ORDER[ parent ]?.indexOf( child ) ?? -1;
}

/**
 * Index at which to insert a child so that the order stays valid.
 *
 * @param parent   Local name of the parent.
 * @param siblings Local names of the present children.
 * @param child    Local name of the new child.
 * @return Index into `siblings`.
 */
export function insertionIndex(
	parent: string,
	siblings: string[],
	child: string
): number {
	const rank = childRank( parent, child );
	let index = 0;
	siblings.forEach( ( name, i ) => {
		const other = childRank( parent, name );
		if ( other >= 0 && other <= rank ) {
			index = i + 1;
		}
	} );
	return index;
}
