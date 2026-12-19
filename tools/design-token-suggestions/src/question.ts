import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tokens } from '@wordpress/theme/design-tokens.js';
import { getTokenProperty } from './colors.ts';
import type { ColorContext } from './context.ts';
import type { ChoiceRequest } from './decision-api.ts';

export const REPOSITORY_ROOT = fileURLToPath(
	new URL( '../../../', import.meta.url )
);

const TOKENS_DOC = 'packages/theme/docs/tokens.md';

/** The option for a color that no token should replace. */
export const NONE = 'none';

const NONE_DESCRIPTION =
	'No token fits. The hardcoded color is intentional, for example to match content that the design system does not style.';

/** The id of the question in a request. */
export const QUESTION_ID = 'token';

/**
 * Reads the token selection guidance from `tokens.md`, without the generated
 * token tables, which the candidates already describe.
 *
 * @param ref A git ref to read `tokens.md` from, to compare versions of the
 *            guidance. Without it, the working tree version.
 * @return The guidance.
 */
export function readTokensGuide( ref?: string ): string {
	const text = ref
		? execFileSync( 'git', [ 'show', `${ ref }:${ TOKENS_DOC }` ], {
				cwd: REPOSITORY_ROOT,
				encoding: 'utf8',
			} )
		: readFileSync( path.join( REPOSITORY_ROOT, TOKENS_DOC ), 'utf8' );
	return text.slice(
		text.indexOf( '## How to pick a token' ),
		text.indexOf( '## Semantic tokens' )
	);
}

/**
 * The description of an option, as the model reads it.
 *
 * @param option A token name, or `none`.
 * @return The description.
 */
export function getDescription( option: string ): string {
	if ( option === NONE ) {
		return NONE_DESCRIPTION;
	}
	return (
		( tokens as Record< string, { $description?: string } > )[ option ]
			?.$description ?? ''
	);
}

/**
 * The tokens that can replace a color in a property, with their descriptions,
 * and a `none` option for a color that should stay as it is.
 *
 * @param property CSS property.
 * @return Options and their descriptions.
 */
function getCandidates( property: string ): Record< string, string > {
	const prefix = `--wpds-color-${ getTokenProperty( property ) }-`;
	return Object.fromEntries(
		[
			...Object.keys( tokens ).filter( ( name ) =>
				name.startsWith( prefix )
			),
			NONE,
		].map( ( option ) => [ option, getDescription( option ) ] )
	);
}

/**
 * Builds a request with one question: which token fits the color.
 *
 * @param context What the model reads about the color.
 * @param guide   The token selection guidance.
 * @param model   Model name.
 * @return The request body.
 */
export function buildRequest(
	context: ColorContext,
	guide: string,
	model: string
): ChoiceRequest {
	return {
		model,
		state: context,
		questions: {
			[ QUESTION_ID ]: {
				type: 'choice',
				instructions: {
					question: `Which design system token should replace the hardcoded color \`${ context.hardcodedValue }\` in the \`${ context.property }\` of \`${ context.selector }\`? Choose by the role and state of the element, as the guide describes.`,
					guide,
				},
				criteria: getCandidates( context.property ),
			},
		},
	};
}
