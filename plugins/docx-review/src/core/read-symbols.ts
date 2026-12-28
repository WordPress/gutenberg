/** Unicode for the characters of the Symbol and Wingdings fonts. */

// Symbol, from 0x20 to 0x7e and 0xa0 to 0xfe; a space where there is none.
const SYMBOL_LOW =
	' !∀#∃%&∋()∗+,−./0123456789:;<=>?≅ΑΒΧΔΕΦΓΗΙϑΚΛΜΝΟΠΘΡΣΤΥςΩΞΨΖ[∴]⊥_‾αβχδεφγηιϕκλμνοπθρστυϖωξψζ{|}∼';
const SYMBOL_HIGH =
	'€ϒ′≤⁄∞ƒ♣♦♥♠↔←↑→↓°±″≥×∝∂∙÷≠≡≈…⏐⎯↵ℵℑℜ℘⊗⊕∅∩∪⊃⊇⊄⊂⊆∈∉∠∇®©™∏√⋅¬∧∨⇔⇐⇑⇒⇓◊〈®©™∑⎛⎜⎝⎡⎢⎣⎧⎨⎩⎪ 〉∫⌠⎮⌡⎞⎟⎠⎤⎥⎦⎫⎬⎭';

// Wingdings from 0x20 to 0xfe, by the mapping in the Unicode standard.
const WINGDINGS =
	' 🖉✂✁👓🕭🕮🕯🕿✆🖂🖃📪📫📬📭🗀🗁🗎🗏🗐🗄⏳🖮🖰🖲🖳🖴🖫🖬✇✍🖎✌🖏👍👎☜☞☝☟🖐☺😐☹💣🕱🏳🏱✈☼🌢❄🕆✞🕈✠✡☪☯🕉☸♈♉♊♋♌♍♎♏♐♑♒♓🙰🙵●🔾■□🞐❑❒🞟⧫◆❖🞙⌧⮹⌘🏵🏶🙶🙷 ⓪①②③④⑤⑥⑦⑧⑨⑩⓿❶❷❸❹❺❻❼❽❾❿        ·•⚬🞆🞈🞊◉◎🔿▪◻🟂✦★✶✴✹✵⯐⌖⟡⌑⯑✪✰🕐🕑🕒🕓🕔🕕🕖🕗🕘🕙🕚🕛                  ⌫⌦⮘⮚⮙⮛⮈⮊⮉⮋🡨🡪🡩🡫🡬🡭🡯🡮🡸🡺🡹🡻🡼🡽🡿🡾⇦⇨⇧⇩⬄⇳⬁⬀⬃⬂🢬🢭🗶✔🗷🗹';
// Webdings from 0x21 to 0x7e, by the same mapping.
const WEBDINGS =
	'🕷🕸🕲🕶🏆🎖🖇🗨🗩🗰🗱🌶🎗🙾🙼🗕🗖🗗⏴⏵⏶⏷⏪⏩⏮⏭⏸⏹⏺🗚🗛🗣🛠🏗🏘🏙🏚🏜🏭🏛🏠🏖🏝🛣🔍🏔👁👂🏞🏕🛤🏟🛳🕬🕫🕨🔈🎔🎕🗬🙽🗭🗪🗫✔🚲⬜🛡📦🛱⬛🚑🛈🛩🛰🟈🕴⚫🛥🚔🗘🗙❓🛲🚇🚍⛳🛇⊖🚭🗮⏐🗯🗲';

const WINGDINGS_2: Record< number, string > = {
	0x4f: '🗴',
	0x50: '✓',
	0x51: '🗵',
	0x52: '☑',
	0x53: '☒',
	0xa3: '⬜',
};

function symbolOf( font: string, code: number ): string {
	const low = code >= 0xf000 && code <= 0xf0ff ? code - 0xf000 : code;
	let text: string | undefined;
	if ( font === 'symbol' ) {
		text =
			low >= 0x20 && low <= 0x7e
				? [ ...SYMBOL_LOW ][ low - 0x20 ]
				: [ ...SYMBOL_HIGH ][ low - 0xa0 ];
	} else if ( font === 'wingdings' ) {
		text = [ ...WINGDINGS ][ low - 0x20 ];
	} else if ( font === 'webdings' ) {
		text = [ ...WEBDINGS ][ low - 0x21 ];
	} else if ( font === 'wingdings 2' ) {
		text = WINGDINGS_2[ low ];
	}
	return text === ' ' ? '' : ( text ?? '' );
}

/**
 * Text typed in a symbol font, as it looks. The letters are stored as they
 * were typed or in the private-use area.
 *
 * @param font Name of the font.
 * @param text The text as stored.
 */
export function symbolFontText( font: string, text: string ): string {
	const name = font.toLowerCase();
	const known = /^(?:symbol|webdings|wingdings(?: 2)?)$/.test( name );
	return text.replace(
		known ? /[!-\u00ff\uf020-\uf0ff]/g : /[\uf020-\uf0ff]/g,
		( char ) =>
			symbolOf( known ? name : 'symbol', char.charCodeAt( 0 ) ) || char
	);
}

/**
 * The character a `w:sym` stands for, '' when there is no standard one.
 *
 * @param font Name of the font.
 * @param char Hexadecimal code as in the file.
 */
export function symbolText(
	font: string | undefined,
	char: string | undefined
): string {
	const code = parseInt( char ?? '', 16 );
	if ( ! ( code > 0 && code <= 0x10ffff ) ) {
		return '';
	}
	const symbol = symbolOf( ( font ?? '' ).toLowerCase(), code );
	return symbol || ( code >= 0xe000 && code <= 0xf8ff )
		? symbol
		: String.fromCodePoint( code );
}
