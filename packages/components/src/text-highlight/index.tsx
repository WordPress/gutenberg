import removeAccents from 'remove-accents';
import { escapeRegExp } from '../utils/strings';
import type { TextHighlightProps } from './types';

/**
 * Removes accents from a string, including separate combining marks.
 *
 * @param value String to normalize.
 */
const normalize = ( value: string ) =>
	removeAccents( value ).replace( /[\u0300-\u036f]/g, '' );

/**
 * Splits a text on the matches of a search term, ignoring case and accents.
 *
 * @param text Text to split.
 * @param term Search term.
 *
 * @return The parts of the text. The matches are at odd indexes.
 */
function splitMatches( text: string, term: string ): string[] {
	// Removing accents can change the length of the text, so keep track of where
	// each normalized character comes from.
	let normalizedText = '';
	const offsets: number[] = [];
	let offset = 0;
	for ( const character of text ) {
		const normalizedCharacter = normalize( character );
		for ( let i = 0; i < normalizedCharacter.length; i++ ) {
			offsets.push( offset );
		}
		normalizedText += normalizedCharacter;
		offset += character.length;
	}
	offsets.push( text.length );

	const parts: string[] = [];
	let end = 0;
	for ( const match of normalizedText.matchAll(
		new RegExp( escapeRegExp( term ), 'gi' )
	) ) {
		const matchStart = Math.max( offsets[ match.index ], end );
		let endIndex = match.index + match[ 0 ].length;
		// Include the whole character if only a part of it matches, such as the
		// "E" that "Æ" has once normalized.
		while ( offsets[ endIndex ] === offsets[ endIndex - 1 ] ) {
			endIndex++;
		}
		if ( offsets[ endIndex ] <= matchStart ) {
			continue;
		}
		parts.push(
			text.slice( end, matchStart ),
			text.slice( matchStart, offsets[ endIndex ] )
		);
		end = offsets[ endIndex ];
	}
	parts.push( text.slice( end ) );
	return parts;
}

/**
 * Highlights occurrences of a given string within another string of text. Wraps
 * each match with a `<mark>` tag which provides browser default styling.
 *
 * ```jsx
 * import { TextHighlight } from '@wordpress/components';
 *
 * const MyTextHighlight = () => (
 *   <TextHighlight
 *     text="Why do we like Gutenberg? Because Gutenberg is the best!"
 *     highlight="Gutenberg"
 *   />
 * );
 * ```
 */
export const TextHighlight = ( props: TextHighlightProps ) => {
	const { text = '', highlight = '' } = props;
	const term = normalize( highlight.trim() );

	if ( ! term ) {
		return <>{ text }</>;
	}

	return (
		<>
			{ splitMatches( text, term ).map( ( part, index ) =>
				index % 2 ? <mark key={ index }>{ part }</mark> : part
			) }
		</>
	);
};

TextHighlight.displayName = 'TextHighlight';

export default TextHighlight;
