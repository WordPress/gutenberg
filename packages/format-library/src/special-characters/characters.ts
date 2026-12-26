import { __, _x } from '@wordpress/i18n';

export interface SpecialCharacter {
	/**
	 * The character inserted into the text.
	 */
	char: string;
	/**
	 * A translated, human-readable name. It is the character's accessible
	 * name and the text that search matches against.
	 */
	name: string;
	/**
	 * What the grid shows for a character with no visible glyph, such as a
	 * space. Not translated: like a code point, it names the character
	 * itself.
	 */
	symbol?: string;
	/**
	 * Other terms search matches, such as an abbreviation.
	 */
	keywords?: string[];
}

export interface SpecialCharacterCategory {
	slug: string;
	label: string;
	characters: SpecialCharacter[];
}

/**
 * Builds the character list. It is a function, not a constant, so the names
 * are translated when the popover opens, after locale data has loaded.
 */
export function getSpecialCharacterCategories(): SpecialCharacterCategory[] {
	return [
		{
			slug: 'punctuation',
			label: __( 'Punctuation' ),
			characters: [
				{ char: '–', name: _x( 'En dash', 'special character name' ) },
				{ char: '—', name: _x( 'Em dash', 'special character name' ) },
				{
					char: '‒',
					name: _x( 'Figure dash', 'special character name' ),
				},
				{ char: '…', name: _x( 'Ellipsis', 'special character name' ) },
				{ char: '•', name: _x( 'Bullet', 'special character name' ) },
				{
					char: '·',
					name: _x( 'Middle dot', 'special character name' ),
				},
				{
					char: '‘',
					name: _x(
						'Left single quotation mark',
						'special character name'
					),
				},
				{
					char: '’',
					name: _x(
						'Right single quotation mark',
						'special character name'
					),
				},
				{
					char: '“',
					name: _x(
						'Left double quotation mark',
						'special character name'
					),
				},
				{
					char: '”',
					name: _x(
						'Right double quotation mark',
						'special character name'
					),
				},
				{
					char: '‚',
					name: _x(
						'Single low quotation mark',
						'special character name'
					),
				},
				{
					char: '„',
					name: _x(
						'Double low quotation mark',
						'special character name'
					),
				},
				{
					char: '‹',
					name: _x(
						'Single left-pointing angle quotation mark',
						'special character name'
					),
				},
				{
					char: '›',
					name: _x(
						'Single right-pointing angle quotation mark',
						'special character name'
					),
				},
				{
					char: '«',
					name: _x(
						'Left-pointing double angle quotation mark',
						'special character name'
					),
				},
				{
					char: '»',
					name: _x(
						'Right-pointing double angle quotation mark',
						'special character name'
					),
				},
				{ char: '′', name: _x( 'Prime', 'special character name' ) },
				{
					char: '″',
					name: _x( 'Double prime', 'special character name' ),
				},
				{
					char: '¡',
					name: _x(
						'Inverted exclamation mark',
						'special character name'
					),
				},
				{
					char: '¿',
					name: _x(
						'Inverted question mark',
						'special character name'
					),
				},
				{
					char: '§',
					name: _x( 'Section sign', 'special character name' ),
				},
				{
					char: '¶',
					name: _x( 'Pilcrow sign', 'special character name' ),
				},
				{ char: '†', name: _x( 'Dagger', 'special character name' ) },
				{
					char: '‡',
					name: _x( 'Double dagger', 'special character name' ),
				},
				{
					char: '№',
					name: _x( 'Numero sign', 'special character name' ),
				},
				{
					char: '\u00a0',
					name: _x( 'Non-breaking space', 'special character name' ),
					symbol: 'NBSP',
					keywords: [ 'nbsp' ],
				},
			],
		},
		{
			slug: 'currency',
			label: __( 'Currency' ),
			characters: [
				{
					char: '¢',
					name: _x( 'Cent sign', 'special character name' ),
				},
				{
					char: '£',
					name: _x( 'Pound sign', 'special character name' ),
				},
				{ char: '¥', name: _x( 'Yen sign', 'special character name' ) },
				{
					char: '€',
					name: _x( 'Euro sign', 'special character name' ),
				},
				{
					char: '₹',
					name: _x( 'Indian rupee sign', 'special character name' ),
				},
				{
					char: '₽',
					name: _x( 'Ruble sign', 'special character name' ),
				},
				{ char: '₩', name: _x( 'Won sign', 'special character name' ) },
				{
					char: '₪',
					name: _x( 'New sheqel sign', 'special character name' ),
				},
				{
					char: '₫',
					name: _x( 'Dong sign', 'special character name' ),
				},
				{
					char: '₱',
					name: _x( 'Peso sign', 'special character name' ),
				},
				{
					char: '₺',
					name: _x( 'Turkish lira sign', 'special character name' ),
				},
				{
					char: '₴',
					name: _x( 'Hryvnia sign', 'special character name' ),
				},
				{
					char: '₦',
					name: _x( 'Naira sign', 'special character name' ),
				},
				{
					char: '₿',
					name: _x( 'Bitcoin sign', 'special character name' ),
				},
				{
					char: '¤',
					name: _x( 'Currency sign', 'special character name' ),
				},
				{
					char: 'ƒ',
					name: _x( 'Florin sign', 'special character name' ),
				},
			],
		},
		{
			slug: 'symbols',
			label: _x( 'Symbols', 'special characters category' ),
			characters: [
				{
					char: '©',
					name: _x( 'Copyright sign', 'special character name' ),
				},
				{
					char: '®',
					name: _x( 'Registered sign', 'special character name' ),
				},
				{
					char: '™',
					name: _x( 'Trade mark sign', 'special character name' ),
				},
				{
					char: '℠',
					name: _x( 'Service mark', 'special character name' ),
				},
				{
					char: '℗',
					name: _x(
						'Sound recording copyright',
						'special character name'
					),
				},
				{
					char: '°',
					name: _x( 'Degree sign', 'special character name' ),
				},
				{
					char: 'µ',
					name: _x( 'Micro sign', 'special character name' ),
				},
				{
					char: '‰',
					name: _x( 'Per mille sign', 'special character name' ),
				},
				{
					char: '★',
					name: _x( 'Black star', 'special character name' ),
				},
				{
					char: '☆',
					name: _x( 'White star', 'special character name' ),
				},
				{
					char: '✓',
					name: _x( 'Check mark', 'special character name' ),
				},
				{ char: '✗', name: _x( 'Ballot X', 'special character name' ) },
				{
					char: '♠',
					name: _x( 'Black spade suit', 'special character name' ),
				},
				{
					char: '♣',
					name: _x( 'Black club suit', 'special character name' ),
				},
				{
					char: '♥',
					name: _x( 'Black heart suit', 'special character name' ),
				},
				{
					char: '♦',
					name: _x( 'Black diamond suit', 'special character name' ),
				},
				{
					char: '♀',
					name: _x( 'Female sign', 'special character name' ),
				},
				{
					char: '♂',
					name: _x( 'Male sign', 'special character name' ),
				},
			],
		},
		{
			slug: 'math',
			label: _x( 'Math', 'special characters category' ),
			characters: [
				{
					char: '±',
					name: _x( 'Plus-minus sign', 'special character name' ),
				},
				{
					char: '−',
					name: _x( 'Minus sign', 'special character name' ),
				},
				{
					char: '×',
					name: _x( 'Multiplication sign', 'special character name' ),
				},
				{
					char: '÷',
					name: _x( 'Division sign', 'special character name' ),
				},
				{
					char: '=',
					name: _x( 'Equals sign', 'special character name' ),
				},
				{
					char: '≠',
					name: _x( 'Not equal to', 'special character name' ),
				},
				{
					char: '≈',
					name: _x( 'Almost equal to', 'special character name' ),
				},
				{
					char: '≡',
					name: _x( 'Identical to', 'special character name' ),
				},
				{
					char: '<',
					name: _x( 'Less-than sign', 'special character name' ),
				},
				{
					char: '>',
					name: _x( 'Greater-than sign', 'special character name' ),
				},
				{
					char: '≤',
					name: _x(
						'Less-than or equal to',
						'special character name'
					),
				},
				{
					char: '≥',
					name: _x(
						'Greater-than or equal to',
						'special character name'
					),
				},
				{ char: '∞', name: _x( 'Infinity', 'special character name' ) },
				{
					char: '√',
					name: _x( 'Square root', 'special character name' ),
				},
				{
					char: '∑',
					name: _x( 'N-ary summation', 'special character name' ),
				},
				{
					char: '∏',
					name: _x( 'N-ary product', 'special character name' ),
				},
				{ char: '∫', name: _x( 'Integral', 'special character name' ) },
				{
					char: '∂',
					name: _x(
						'Partial differential',
						'special character name'
					),
				},
				{
					char: '∆',
					name: _x( 'Increment', 'special character name' ),
				},
				{ char: '∇', name: _x( 'Nabla', 'special character name' ) },
				{
					char: '∈',
					name: _x( 'Element of', 'special character name' ),
				},
				{
					char: '∉',
					name: _x( 'Not an element of', 'special character name' ),
				},
				{
					char: '∩',
					name: _x( 'Intersection', 'special character name' ),
				},
				{ char: '∪', name: _x( 'Union', 'special character name' ) },
				{
					char: '⊂',
					name: _x( 'Subset of', 'special character name' ),
				},
				{
					char: '⊃',
					name: _x( 'Superset of', 'special character name' ),
				},
				{ char: '∀', name: _x( 'For all', 'special character name' ) },
				{
					char: '∃',
					name: _x( 'There exists', 'special character name' ),
				},
				{ char: '¬', name: _x( 'Not sign', 'special character name' ) },
				{ char: '∠', name: _x( 'Angle', 'special character name' ) },
				{
					char: '⊥',
					name: _x( 'Perpendicular', 'special character name' ),
				},
				{
					char: '∝',
					name: _x( 'Proportional to', 'special character name' ),
				},
				{
					char: '½',
					name: _x(
						'Vulgar fraction one half',
						'special character name'
					),
				},
				{
					char: '⅓',
					name: _x(
						'Vulgar fraction one third',
						'special character name'
					),
				},
				{
					char: '⅔',
					name: _x(
						'Vulgar fraction two thirds',
						'special character name'
					),
				},
				{
					char: '¼',
					name: _x(
						'Vulgar fraction one quarter',
						'special character name'
					),
				},
				{
					char: '¾',
					name: _x(
						'Vulgar fraction three quarters',
						'special character name'
					),
				},
				{
					char: '⅕',
					name: _x(
						'Vulgar fraction one fifth',
						'special character name'
					),
				},
				{
					char: '⅖',
					name: _x(
						'Vulgar fraction two fifths',
						'special character name'
					),
				},
				{
					char: '⅗',
					name: _x(
						'Vulgar fraction three fifths',
						'special character name'
					),
				},
				{
					char: '⅘',
					name: _x(
						'Vulgar fraction four fifths',
						'special character name'
					),
				},
				{
					char: '⅙',
					name: _x(
						'Vulgar fraction one sixth',
						'special character name'
					),
				},
				{
					char: '⅚',
					name: _x(
						'Vulgar fraction five sixths',
						'special character name'
					),
				},
				{
					char: '⅐',
					name: _x(
						'Vulgar fraction one seventh',
						'special character name'
					),
				},
				{
					char: '⅛',
					name: _x(
						'Vulgar fraction one eighth',
						'special character name'
					),
				},
				{
					char: '⅜',
					name: _x(
						'Vulgar fraction three eighths',
						'special character name'
					),
				},
				{
					char: '⅝',
					name: _x(
						'Vulgar fraction five eighths',
						'special character name'
					),
				},
				{
					char: '⅞',
					name: _x(
						'Vulgar fraction seven eighths',
						'special character name'
					),
				},
				{
					char: '⅑',
					name: _x(
						'Vulgar fraction one ninth',
						'special character name'
					),
				},
				{
					char: '⅒',
					name: _x(
						'Vulgar fraction one tenth',
						'special character name'
					),
				},
				{
					char: '¹',
					name: _x( 'Superscript one', 'special character name' ),
				},
				{
					char: '²',
					name: _x( 'Superscript two', 'special character name' ),
				},
				{
					char: '³',
					name: _x( 'Superscript three', 'special character name' ),
				},
			],
		},
		{
			slug: 'music',
			label: _x( 'Music', 'special characters category' ),
			characters: [
				{
					char: '♩',
					name: _x( 'Quarter note', 'special character name' ),
				},
				{
					char: '♪',
					name: _x( 'Eighth note', 'special character name' ),
				},
				{
					char: '♫',
					name: _x( 'Beamed eighth notes', 'special character name' ),
				},
				{
					char: '♬',
					name: _x(
						'Beamed sixteenth notes',
						'special character name'
					),
				},
				{
					char: '♭',
					name: _x( 'Music flat sign', 'special character name' ),
				},
				{
					char: '♮',
					name: _x( 'Music natural sign', 'special character name' ),
				},
				{
					char: '♯',
					name: _x( 'Music sharp sign', 'special character name' ),
				},
			],
		},
		{
			slug: 'arrows',
			label: __( 'Arrows' ),
			characters: [
				{
					char: '←',
					name: _x( 'Leftwards arrow', 'special character name' ),
				},
				{
					char: '↑',
					name: _x( 'Upwards arrow', 'special character name' ),
				},
				{
					char: '→',
					name: _x( 'Rightwards arrow', 'special character name' ),
				},
				{
					char: '↓',
					name: _x( 'Downwards arrow', 'special character name' ),
				},
				{
					char: '↔',
					name: _x( 'Left right arrow', 'special character name' ),
				},
				{
					char: '↕',
					name: _x( 'Up down arrow', 'special character name' ),
				},
				{
					char: '↖',
					name: _x( 'North west arrow', 'special character name' ),
				},
				{
					char: '↗',
					name: _x( 'North east arrow', 'special character name' ),
				},
				{
					char: '↘',
					name: _x( 'South east arrow', 'special character name' ),
				},
				{
					char: '↙',
					name: _x( 'South west arrow', 'special character name' ),
				},
				{
					char: '↩',
					name: _x(
						'Leftwards arrow with hook',
						'special character name'
					),
				},
				{
					char: '↪',
					name: _x(
						'Rightwards arrow with hook',
						'special character name'
					),
				},
				{
					char: '⇐',
					name: _x(
						'Leftwards double arrow',
						'special character name'
					),
				},
				{
					char: '⇒',
					name: _x(
						'Rightwards double arrow',
						'special character name'
					),
				},
				{
					char: '⇔',
					name: _x(
						'Left right double arrow',
						'special character name'
					),
				},
			],
		},
		{
			slug: 'latin',
			label: __( 'Latin' ),
			characters: [
				{
					char: 'À',
					name: _x(
						'Latin capital letter A with grave',
						'special character name'
					),
				},
				{
					char: 'Á',
					name: _x(
						'Latin capital letter A with acute',
						'special character name'
					),
				},
				{
					char: 'Â',
					name: _x(
						'Latin capital letter A with circumflex',
						'special character name'
					),
				},
				{
					char: 'Ã',
					name: _x(
						'Latin capital letter A with tilde',
						'special character name'
					),
				},
				{
					char: 'Ä',
					name: _x(
						'Latin capital letter A with diaeresis',
						'special character name'
					),
				},
				{
					char: 'Å',
					name: _x(
						'Latin capital letter A with ring above',
						'special character name'
					),
				},
				{
					char: 'Æ',
					name: _x(
						'Latin capital letter AE',
						'special character name'
					),
				},
				{
					char: 'Ç',
					name: _x(
						'Latin capital letter C with cedilla',
						'special character name'
					),
				},
				{
					char: 'Ć',
					name: _x(
						'Latin capital letter C with acute',
						'special character name'
					),
				},
				{
					char: 'Ḉ',
					name: _x(
						'Latin capital letter C with cedilla and acute',
						'special character name'
					),
				},
				{
					char: 'È',
					name: _x(
						'Latin capital letter E with grave',
						'special character name'
					),
				},
				{
					char: 'É',
					name: _x(
						'Latin capital letter E with acute',
						'special character name'
					),
				},
				{
					char: 'Ê',
					name: _x(
						'Latin capital letter E with circumflex',
						'special character name'
					),
				},
				{
					char: 'Ë',
					name: _x(
						'Latin capital letter E with diaeresis',
						'special character name'
					),
				},
				{
					char: 'Ì',
					name: _x(
						'Latin capital letter I with grave',
						'special character name'
					),
				},
				{
					char: 'Í',
					name: _x(
						'Latin capital letter I with acute',
						'special character name'
					),
				},
				{
					char: 'Î',
					name: _x(
						'Latin capital letter I with circumflex',
						'special character name'
					),
				},
				{
					char: 'Ï',
					name: _x(
						'Latin capital letter I with diaeresis',
						'special character name'
					),
				},
				{
					char: 'Ñ',
					name: _x(
						'Latin capital letter N with tilde',
						'special character name'
					),
				},
				{
					char: 'Ò',
					name: _x(
						'Latin capital letter O with grave',
						'special character name'
					),
				},
				{
					char: 'Ó',
					name: _x(
						'Latin capital letter O with acute',
						'special character name'
					),
				},
				{
					char: 'Ô',
					name: _x(
						'Latin capital letter O with circumflex',
						'special character name'
					),
				},
				{
					char: 'Õ',
					name: _x(
						'Latin capital letter O with tilde',
						'special character name'
					),
				},
				{
					char: 'Ö',
					name: _x(
						'Latin capital letter O with diaeresis',
						'special character name'
					),
				},
				{
					char: 'Ø',
					name: _x(
						'Latin capital letter O with stroke',
						'special character name'
					),
				},
				{
					char: 'Œ',
					name: _x(
						'Latin capital ligature OE',
						'special character name'
					),
				},
				{
					char: 'Ù',
					name: _x(
						'Latin capital letter U with grave',
						'special character name'
					),
				},
				{
					char: 'Ú',
					name: _x(
						'Latin capital letter U with acute',
						'special character name'
					),
				},
				{
					char: 'Û',
					name: _x(
						'Latin capital letter U with circumflex',
						'special character name'
					),
				},
				{
					char: 'Ü',
					name: _x(
						'Latin capital letter U with diaeresis',
						'special character name'
					),
				},
				{
					char: 'Ý',
					name: _x(
						'Latin capital letter Y with acute',
						'special character name'
					),
				},
				{
					char: 'ẞ',
					name: _x(
						'Latin capital letter sharp s',
						'special character name'
					),
				},
				{
					char: 'à',
					name: _x(
						'Latin small letter a with grave',
						'special character name'
					),
				},
				{
					char: 'á',
					name: _x(
						'Latin small letter a with acute',
						'special character name'
					),
				},
				{
					char: 'â',
					name: _x(
						'Latin small letter a with circumflex',
						'special character name'
					),
				},
				{
					char: 'ã',
					name: _x(
						'Latin small letter a with tilde',
						'special character name'
					),
				},
				{
					char: 'ä',
					name: _x(
						'Latin small letter a with diaeresis',
						'special character name'
					),
				},
				{
					char: 'å',
					name: _x(
						'Latin small letter a with ring above',
						'special character name'
					),
				},
				{
					char: 'æ',
					name: _x(
						'Latin small letter ae',
						'special character name'
					),
				},
				{
					char: 'ç',
					name: _x(
						'Latin small letter c with cedilla',
						'special character name'
					),
				},
				{
					char: 'ć',
					name: _x(
						'Latin small letter c with acute',
						'special character name'
					),
				},
				{
					char: 'ḉ',
					name: _x(
						'Latin small letter c with cedilla and acute',
						'special character name'
					),
				},
				{
					char: 'è',
					name: _x(
						'Latin small letter e with grave',
						'special character name'
					),
				},
				{
					char: 'é',
					name: _x(
						'Latin small letter e with acute',
						'special character name'
					),
				},
				{
					char: 'ê',
					name: _x(
						'Latin small letter e with circumflex',
						'special character name'
					),
				},
				{
					char: 'ë',
					name: _x(
						'Latin small letter e with diaeresis',
						'special character name'
					),
				},
				{
					char: 'ì',
					name: _x(
						'Latin small letter i with grave',
						'special character name'
					),
				},
				{
					char: 'í',
					name: _x(
						'Latin small letter i with acute',
						'special character name'
					),
				},
				{
					char: 'î',
					name: _x(
						'Latin small letter i with circumflex',
						'special character name'
					),
				},
				{
					char: 'ï',
					name: _x(
						'Latin small letter i with diaeresis',
						'special character name'
					),
				},
				{
					char: 'ñ',
					name: _x(
						'Latin small letter n with tilde',
						'special character name'
					),
				},
				{
					char: 'ò',
					name: _x(
						'Latin small letter o with grave',
						'special character name'
					),
				},
				{
					char: 'ó',
					name: _x(
						'Latin small letter o with acute',
						'special character name'
					),
				},
				{
					char: 'ô',
					name: _x(
						'Latin small letter o with circumflex',
						'special character name'
					),
				},
				{
					char: 'õ',
					name: _x(
						'Latin small letter o with tilde',
						'special character name'
					),
				},
				{
					char: 'ö',
					name: _x(
						'Latin small letter o with diaeresis',
						'special character name'
					),
				},
				{
					char: 'ø',
					name: _x(
						'Latin small letter o with stroke',
						'special character name'
					),
				},
				{
					char: 'œ',
					name: _x(
						'Latin small ligature oe',
						'special character name'
					),
				},
				{
					char: 'ù',
					name: _x(
						'Latin small letter u with grave',
						'special character name'
					),
				},
				{
					char: 'ú',
					name: _x(
						'Latin small letter u with acute',
						'special character name'
					),
				},
				{
					char: 'û',
					name: _x(
						'Latin small letter u with circumflex',
						'special character name'
					),
				},
				{
					char: 'ü',
					name: _x(
						'Latin small letter u with diaeresis',
						'special character name'
					),
				},
				{
					char: 'ý',
					name: _x(
						'Latin small letter y with acute',
						'special character name'
					),
				},
				{
					char: 'ÿ',
					name: _x(
						'Latin small letter y with diaeresis',
						'special character name'
					),
				},
				{
					char: 'ß',
					name: _x(
						'Latin small letter sharp s',
						'special character name'
					),
				},
			],
		},
		{
			slug: 'greek',
			label: __( 'Greek' ),
			characters: [
				{
					char: 'Α',
					name: _x(
						'Greek capital letter alpha',
						'special character name'
					),
				},
				{
					char: 'Β',
					name: _x(
						'Greek capital letter beta',
						'special character name'
					),
				},
				{
					char: 'Γ',
					name: _x(
						'Greek capital letter gamma',
						'special character name'
					),
				},
				{
					char: 'Δ',
					name: _x(
						'Greek capital letter delta',
						'special character name'
					),
				},
				{
					char: 'Θ',
					name: _x(
						'Greek capital letter theta',
						'special character name'
					),
				},
				{
					char: 'Λ',
					name: _x(
						'Greek capital letter lambda',
						'special character name'
					),
				},
				{
					char: 'Π',
					name: _x(
						'Greek capital letter pi',
						'special character name'
					),
				},
				{
					char: 'Σ',
					name: _x(
						'Greek capital letter sigma',
						'special character name'
					),
				},
				{
					char: 'Φ',
					name: _x(
						'Greek capital letter phi',
						'special character name'
					),
				},
				{
					char: 'Ψ',
					name: _x(
						'Greek capital letter psi',
						'special character name'
					),
				},
				{
					char: 'Ω',
					name: _x(
						'Greek capital letter omega',
						'special character name'
					),
				},
				{
					char: 'α',
					name: _x(
						'Greek small letter alpha',
						'special character name'
					),
				},
				{
					char: 'β',
					name: _x(
						'Greek small letter beta',
						'special character name'
					),
				},
				{
					char: 'γ',
					name: _x(
						'Greek small letter gamma',
						'special character name'
					),
				},
				{
					char: 'δ',
					name: _x(
						'Greek small letter delta',
						'special character name'
					),
				},
				{
					char: 'ε',
					name: _x(
						'Greek small letter epsilon',
						'special character name'
					),
				},
				{
					char: 'θ',
					name: _x(
						'Greek small letter theta',
						'special character name'
					),
				},
				{
					char: 'λ',
					name: _x(
						'Greek small letter lambda',
						'special character name'
					),
				},
				{
					char: 'μ',
					name: _x(
						'Greek small letter mu',
						'special character name'
					),
				},
				{
					char: 'π',
					name: _x(
						'Greek small letter pi',
						'special character name'
					),
				},
				{
					char: 'σ',
					name: _x(
						'Greek small letter sigma',
						'special character name'
					),
				},
				{
					char: 'τ',
					name: _x(
						'Greek small letter tau',
						'special character name'
					),
				},
				{
					char: 'φ',
					name: _x(
						'Greek small letter phi',
						'special character name'
					),
				},
				{
					char: 'ψ',
					name: _x(
						'Greek small letter psi',
						'special character name'
					),
				},
				{
					char: 'ω',
					name: _x(
						'Greek small letter omega',
						'special character name'
					),
				},
			],
		},
	];
}

/**
 * Normalises text for search: lower case, with diacritics removed so that
 * typing "e" also finds a name written "é" in a translation.
 *
 * @param text Text to normalise.
 * @return The normalised text.
 */
function normalize( text: string ): string {
	return text
		.normalize( 'NFD' )
		.replace( /[\u0300-\u036f]/g, '' )
		.toLowerCase();
}

/**
 * Finds the characters whose name and keywords contain every word of the
 * search, or which are the searched character itself.
 *
 * @param categories The categories to search.
 * @param search     The search text.
 * @return The matching characters, in category order. A
 *         character that is the search itself comes first, so searching "é"
 *         and pressing Enter inserts "é" rather than "En dash".
 */
export function searchSpecialCharacters(
	categories: SpecialCharacterCategory[],
	search: string
): SpecialCharacter[] {
	const trimmed = search.trim();
	if ( ! trimmed ) {
		return [];
	}
	const words = normalize( trimmed ).split( /\s+/ );
	const results: SpecialCharacter[] = [];
	for ( const category of categories ) {
		for ( const character of category.characters ) {
			const terms = normalize(
				[ character.name, ...( character.keywords ?? [] ) ].join( ' ' )
			);
			if ( character.char === trimmed ) {
				results.unshift( character );
			} else if ( words.every( ( word ) => terms.includes( word ) ) ) {
				results.push( character );
			}
		}
	}
	return results;
}
