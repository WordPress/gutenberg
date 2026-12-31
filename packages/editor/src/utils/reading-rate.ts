import { _x } from '@wordpress/i18n';

/**
 * Default average reading rate, based on the average taken from
 * https://irisreading.com/average-reading-speed-in-various-languages/
 */
const DEFAULT_AVERAGE_READING_RATE = 189;

/**
 * Returns the average reading rate for the current locale.
 *
 * The rate is translatable, so each locale can match it to how fast people
 * read in that language, and to its word count type (words or characters).
 * Falls back to the default rate when the translation isn't a positive number.
 *
 * @return The average number of words (or characters) read per minute.
 */
export function getAverageReadingRate(): number {
	const rate = Number(
		/*
		 * translators: The average number of words read per minute in your language, used to estimate the reading time of a post.
		 * If your word count type is based on characters, enter the average number of characters read per minute instead.
		 * Enter a number only, e.g. 189.
		 */
		_x( '189', 'Average reading rate per minute' )
	);

	return Number.isFinite( rate ) && rate > 0
		? rate
		: DEFAULT_AVERAGE_READING_RATE;
}
