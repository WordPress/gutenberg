/**
 * List of translation functions exposed by the `@wordpress/i18n` package.
 *
 * @type {Set<string>} Translation functions.
 */
const TRANSLATION_FUNCTIONS = new Set( [ '__', '_x', '_n', '_nx' ] );

/**
 * Regular expression to extract placeholder keys from translator comments.
 *
 * It matches common i18n placeholders and comment-only keys, with optional
 * precision and a trailing colon (indicating a description).
 *
 * Breakdown of the regex:
 *```md
 * (?:^|\s|,)       — Non-capturing group that matches the start of the string, a whitespace character, or a comma (ensures proper separation).
 *
 * \s*              — Optional whitespace after the separator.
 *
 * (                — Capturing group for the full placeholder (used as key):
 *   %?             — Optional `%` to allow bare keys like `1`, `label` in comments.
 *   (              — Group for matching placeholder variants:
 *     \(?<named>[a-zA-Z_][a-zA-Z0-9_]*\)        — Named placeholder in the form: %(name)
 *     (?:\.\d+|\.\*)?                           — Optional precision: .2 or .*
 *     [sdf]                                     — Format specifier: s, d, or f
 *
 *     |
 *     (?<positional>[1-9][0-9]*)\$?             — Positional placeholder like %1$
 *     (?:\.\d+|\.\*)?                           — Optional precision
 *     [sdf]                                     — Format specifier
 *
 *     |                                         — OR
 *     (?:\.\d+|\.\*)?[sdf]                      — Unnamed placeholder with optional precision
 *
 *     | [1-9][0-9]*                             — Bare positional key like `1`, `2`
 *     | [sdf]                                   — Just a format type
 *     | [a-zA-Z_][a-zA-Z0-9_]*                  — Bare named key (used in comments)
 *   )
 * )
 *
 * (?<colon>:[ \t]+)? — Optional named group `colon`, matches a colon followed by space or tab,
 *                      indicating that this placeholder has a description in the comment.
 *
 * Flags:
 * g — global, so it matches all placeholders in the comment string.
 * ```
 */
const REGEXP_COMMENT_PLACEHOLDER =
	/(?:^|\s|,)\s*(%?(?:\((?<named>[a-zA-Z_][a-zA-Z0-9_]*)\)(?:\.\d+|\.\*)?[sdf]|(?<positional>[1-9][0-9]*)\$?(?:\.\d+|\.\*)?[sdf]|(?:\.\d+|\.\*)?[sdf]|[1-9][0-9]*|[sdf]|[a-zA-Z_][a-zA-Z0-9_]*))(?<colon>:[ \t]+)?/g;

module.exports = {
	TRANSLATION_FUNCTIONS,
	REGEXP_COMMENT_PLACEHOLDER,
};
