import type { Finding } from './colors.ts';
import { rank } from './decision-api.ts';
import type { ChoiceAnswer } from './decision-api.ts';
import { NONE, getDescription } from './question.ts';

/**
 * The review comment for a hardcoded color. It suggests the top token in a
 * `suggestion` block, unless the model chose `none`, and lists the most likely
 * options with the descriptions that the model read, so a reader can judge the
 * fit too.
 *
 * @param finding The hardcoded color.
 * @param answer  The answer of the model.
 * @return Markdown.
 */
export function formatComment(
	finding: Finding,
	answer: ChoiceAnswer
): string {
	const list = rank( answer, 3 )
		.map(
			( [ option, probability ] ) =>
				`- \`${ option }\` (${ probability.toFixed(
					2
				) }): ${ getDescription( option ) }`
		)
		.join( '\n' );

	if ( answer.choice === NONE ) {
		return [
			'This color is hardcoded. The model found no design system token that fits:',
			'',
			list,
		].join( '\n' );
	}

	const { sourceLine, column, endColumn } = finding;
	const replaced =
		sourceLine.slice( 0, column - 1 ) +
		`var(${ answer.choice })` +
		sourceLine.slice( endColumn - 1 );

	return [
		'This color is hardcoded. A design system token adapts to the theme:',
		'',
		'```suggestion',
		replaced,
		'```',
		'',
		'The tokens that the model found most likely:',
		'',
		list,
	].join( '\n' );
}
