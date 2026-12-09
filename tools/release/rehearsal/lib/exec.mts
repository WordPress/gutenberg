/**
 * Process execution with a transcript of every command the harness runs.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';

/**
 * Runs a command and resolves with its exit status and output.
 *
 * Output is appended to `logFile` when given and echoed with `echo`. The
 * promise rejects only when `check` is true and the command fails.
 *
 * @param {string}   command              Executable.
 * @param {string[]} args                 Arguments.
 * @param {Object}   options              Options.
 * @param {string}   options.cwd          Working directory.
 * @param {Object}   options.env          Complete environment for the child.
 * @param {string}   [options.input]      Data written to stdin.
 * @param {string}   [options.logFile]    File that receives the command line and its output.
 * @param {boolean}  [options.check]      Reject on a non-zero exit. Defaults to true.
 * @param {boolean}  [options.echo]       Copy output to this process's stderr.
 * @param {Object}   [options.transcript] Transcript that records the command.
 *
 * @return {Promise<{code: number, signal: ?string, stdout: string, stderr: string, durationMs: number}>} Result.
 */
export function run( command, args, options ) {
	const {
		cwd,
		env,
		input,
		logFile,
		check = true,
		echo = false,
		transcript,
	} = options;
	const started = Date.now();
	const line = [ command, ...args ].map( quote ).join( ' ' );
	if ( logFile ) {
		fs.appendFileSync( logFile, `\n$ (cd ${ quote( cwd ) }) ${ line }\n` );
	}
	return new Promise( ( resolve, reject ) => {
		const child = spawn( command, args, {
			cwd,
			env,
			stdio: [ input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe' ],
		} );
		const stdout = [];
		const stderr = [];
		const onData = ( chunks, stream ) => ( data ) => {
			chunks.push( data );
			if ( logFile ) {
				fs.appendFileSync( logFile, data );
			}
			if ( echo ) {
				stream.write( data );
			}
		};
		child.stdout.on( 'data', onData( stdout, process.stderr ) );
		child.stderr.on( 'data', onData( stderr, process.stderr ) );
		if ( input !== undefined ) {
			child.stdin.end( input );
		}
		child.on( 'error', reject );
		child.on( 'close', ( code, signal ) => {
			const result = {
				code,
				signal,
				stdout: Buffer.concat( stdout ).toString(),
				stderr: Buffer.concat( stderr ).toString(),
				durationMs: Date.now() - started,
			};
			transcript?.push( {
				command: line,
				cwd,
				code,
				signal,
				durationMs: result.durationMs,
			} );
			if ( logFile ) {
				fs.appendFileSync(
					logFile,
					`\n[exit ${ signal ?? code } after ${ result.durationMs }ms]\n`
				);
			}
			if ( check && code !== 0 ) {
				reject(
					Object.assign(
						new Error(
							`${ line } failed with ${
								signal ?? `exit code ${ code }`
							} in ${ cwd }\n${ result.stderr.slice( -4000 ) }`
						),
						result
					)
				);
				return;
			}
			resolve( result );
		} );
	} );
}

/**
 * Quotes a shell word for display in transcripts.
 *
 * @param {string} word Word.
 *
 * @return {string} Quoted word.
 */
export function quote( word ) {
	return /^[\w@%+=:,./-]+$/.test( word )
		? word
		: `'${ String( word ).replace( /'/g, `'\\''` ) }'`;
}
