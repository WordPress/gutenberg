/**
 * Pre-receive hook for the rehearsal remote.
 *
 * Logs every pushed ref update to `rehearsal-pushes.jsonl` and rejects the
 * push when an update matches a rule in `rehearsal-push-rules.json`. Rules
 * have a `name`, a `ref` regular expression, an `op` (`create`, `update`,
 * `delete` or `any`) and an optional `subject` regular expression matched
 * against the subject of the pushed commit.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ZERO = /^0+$/;

/**
 * Classifies a ref update.
 *
 * @param {string} oldSha Old object name.
 * @param {string} newSha New object name.
 *
 * @return {'create'|'update'|'delete'} Operation.
 */
export function classify( oldSha, newSha ) {
	if ( ZERO.test( oldSha ) ) {
		return 'create';
	}
	return ZERO.test( newSha ) ? 'delete' : 'update';
}

/**
 * Returns the first rule that rejects an update.
 *
 * @param {Array<Object>} rules      Rules.
 * @param {Object}        update     Update.
 * @param {string}        update.ref Ref name.
 * @param {string}        update.op  Operation.
 * @param {() => string}  getSubject Returns the pushed commit's subject.
 *
 * @return {?Object} Matching rule.
 */
export function findRejectingRule( rules, { ref, op }, getSubject ) {
	return (
		rules.find(
			( rule ) =>
				new RegExp( rule.ref ).test( ref ) &&
				( ! rule.op || rule.op === 'any' || rule.op === op ) &&
				( ! rule.subject ||
					( op !== 'delete' &&
						new RegExp( rule.subject ).test( getSubject() ) ) )
		) ?? null
	);
}

if ( fileURLToPath( import.meta.url ) === path.resolve( process.argv[ 1 ] ) ) {
	const gitDir = path.resolve( process.env.GIT_DIR ?? '.' );
	const rulesFile = path.join( gitDir, 'rehearsal-push-rules.json' );
	const rules = fs.existsSync( rulesFile )
		? JSON.parse( fs.readFileSync( rulesFile, 'utf8' ) )
		: [];
	const input = fs.readFileSync( 0, 'utf8' );
	let rejected = false;
	for ( const line of input.split( '\n' ).filter( Boolean ) ) {
		const [ oldSha, newSha, ref ] = line.split( ' ' );
		const op = classify( oldSha, newSha );
		const rule = findRejectingRule( rules, { ref, op }, () =>
			execFileSync( 'git', [ 'log', '-1', '--format=%s', newSha ], {
				encoding: 'utf8',
			} ).trim()
		);
		fs.appendFileSync(
			path.join( gitDir, 'rehearsal-pushes.jsonl' ),
			JSON.stringify( {
				ref,
				op,
				old: oldSha,
				new: newSha,
				rejectedBy: rule?.name ?? null,
			} ) + '\n'
		);
		if ( rule ) {
			rejected = true;
			process.stderr.write(
				`rehearsal: rejected ${ op } of ${ ref } (${ rule.name })\n`
			);
		}
	}
	process.exitCode = rejected ? 1 : 0;
}
