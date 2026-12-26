import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { findHardcodedColors } from './colors.ts';
import { formatComment } from './comment.ts';
import { ask, getDecisionApi } from './decision-api.ts';
import {
	QUESTION_ID,
	REPOSITORY_ROOT,
	buildRequest,
	readTokensGuide,
} from './question.ts';

const USAGE = `Usage: npm run --workspace @wordpress/design-token-suggestion-tools suggest -- [options] <file...>

Prints the review comment that each hardcoded color in the stylesheets would get.

Options:
  --dry-run         Print what the model would read. Does not call the model.
  --docs <git ref>  Read tokens.md from a git ref, such as trunk, not from the
                    working tree.
  --help            Show this message.

Credentials come from the environment, or from tools/design-token-suggestions/.env.
See tools/design-token-suggestions/README.md.`;

/*
 * Values that are already in the environment win, so CI, or a tool that sets
 * variables for one command, can supply them without a file.
 */
const ENV_FILE = new URL( '../.env', import.meta.url );
if ( existsSync( ENV_FILE ) ) {
	process.loadEnvFile( ENV_FILE );
}

const { values, positionals } = parseArgs( {
	options: {
		'dry-run': { type: 'boolean', default: false },
		docs: { type: 'string' },
		help: { type: 'boolean', default: false },
	},
	allowPositionals: true,
} );

if ( values.help || ! positionals.length ) {
	process.stdout.write( `${ USAGE }\n` );
	process.exit( values.help ? 0 : 1 );
}

const api = getDecisionApi();
if ( ! values[ 'dry-run' ] && ! api ) {
	process.stderr.write(
		'Set DECISION_API_URL, DECISION_API_KEY and DECISION_MODEL, or use --dry-run.\n'
	);
	process.exit( 1 );
}

const guide = readTokensGuide( values.docs );

// `npm run --workspace` runs the script in this directory, so paths are
// relative to where npm started.
const startDirectory = process.env.INIT_CWD ?? process.cwd();

for ( const argument of positionals ) {
	const absolutePath = path.resolve( startDirectory, argument );
	const file = path.relative( REPOSITORY_ROOT, absolutePath );

	for ( const finding of findHardcodedColors(
		readFileSync( absolutePath, 'utf8' ),
		file
	) ) {
		process.stdout.write(
			`## ${ file }:${ finding.line }\n\n\`\`\`scss\n${ finding.sourceLine.trim() }\n\`\`\`\n\n`
		);

		if ( ! finding.context ) {
			process.stdout.write(
				'Skipped: the color spans more than one line, or is not in a rule.\n\n'
			);
			continue;
		}

		const request = buildRequest(
			finding.context,
			guide,
			api?.model ?? ''
		);

		if ( values[ 'dry-run' ] || ! api ) {
			const { instructions, criteria } = request.questions[ QUESTION_ID ];
			process.stdout.write(
				`\`\`\`json\n${ JSON.stringify(
					{
						state: request.state,
						question:
							typeof instructions === 'string'
								? instructions
								: instructions.question,
						candidates: Object.keys( criteria ),
					},
					null,
					2
				) }\n\`\`\`\n\n`
			);
			continue;
		}

		const { answers } = await ask( request, api );
		process.stdout.write(
			`${ formatComment( finding, answers[ QUESTION_ID ] ) }\n\n`
		);
	}
}
