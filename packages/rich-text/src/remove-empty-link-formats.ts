import { OBJECT_REPLACEMENT_CHARACTER } from './special-characters';
import type {
	RichTextFormat,
	RichTextFormatList,
	RichTextValue,
} from './types';

type LinkFormat = RichTextFormat & {
	tagName?: string;
};

/**
 * @param format A rich text format or replacement.
 * @return Whether the format represents a link.
 */
export function isLinkFormat( format: LinkFormat | null | undefined ): boolean {
	if ( ! format ) {
		return false;
	}

	return (
		format.type === 'core/link' ||
		format.type === 'a' ||
		format.tagName === 'a'
	);
}

/**
 * @param replacement A rich text replacement.
 * @return Whether the replacement is an empty link.
 */
export function isEmptyLinkReplacement(
	replacement: LinkFormat | null | undefined
): boolean {
	if ( ! isLinkFormat( replacement ) ) {
		return false;
	}

	if ( replacement?.innerHTML ) {
		return false;
	}

	return true;
}

/**
 * @param value Value to inspect.
 * @return Whether the value contains an empty link replacement.
 */
function hasEmptyLinkReplacement( value: RichTextValue ): boolean {
	const { text, replacements } = value;

	for ( let index = 0; index < text.length; index++ ) {
		if (
			text[ index ] === OBJECT_REPLACEMENT_CHARACTER &&
			isEmptyLinkReplacement( replacements[ index ] )
		) {
			return true;
		}
	}

	return false;
}

/**
 * Remove empty link object replacements from a rich text value.
 *
 * @param value Value to clean up.
 * @return A new value with empty links removed.
 */
export function removeEmptyLinkFormats< T extends RichTextValue >(
	value: T
): T {
	if ( ! value?.text || ! hasEmptyLinkReplacement( value ) ) {
		return value;
	}

	const { text, formats, replacements, start, end } = value;
	let removedBeforeStart = 0;
	let removedBeforeEnd = 0;
	const newText: string[] = [];
	const newFormats: Array< RichTextFormatList > = [];
	const newReplacements: Array< RichTextFormat > = [];
	let removedCount = 0;
	let outputIndex = 0;

	for ( let index = 0; index < text.length; index++ ) {
		const character = text[ index ];
		const replacement = replacements[ index ];

		if (
			character === OBJECT_REPLACEMENT_CHARACTER &&
			isEmptyLinkReplacement( replacement )
		) {
			removedCount++;
			if ( start !== undefined ) {
				if ( index < start ) {
					removedBeforeStart++;
				}
				if ( end !== undefined && index < end ) {
					removedBeforeEnd++;
				}
			}
			continue;
		}

		newText.push( character );

		const format = formats[ index ];
		const nextReplacement = replacements[ index ];

		if ( format ) {
			newFormats[ outputIndex ] = format;
		}

		if ( nextReplacement ) {
			newReplacements[ outputIndex ] = nextReplacement;
		}

		outputIndex++;
	}

	// Keep boundary entries that sit after the last character, and preserve
	// the sparse length of the format and replacement arrays.
	const boundaryLength = Math.max( formats.length, replacements.length );
	for ( let index = text.length; index < boundaryLength; index++ ) {
		const format = formats[ index ];
		const nextReplacement = replacements[ index ];

		if ( format ) {
			newFormats[ outputIndex + ( index - text.length ) ] = format;
		}

		if ( nextReplacement ) {
			newReplacements[ outputIndex + ( index - text.length ) ] =
				nextReplacement;
		}
	}

	newFormats.length = Math.max( 0, formats.length - removedCount );
	newReplacements.length = Math.max( 0, replacements.length - removedCount );

	const nextValue: T = {
		...value,
		text: newText.join( '' ),
		formats: newFormats,
		replacements: newReplacements,
	};

	if ( start !== undefined ) {
		nextValue.start = start - removedBeforeStart;
		if ( end !== undefined ) {
			nextValue.end = end - removedBeforeEnd;
		}
	}

	return nextValue;
}
