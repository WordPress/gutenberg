import { glob, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { load } from 'js-yaml';
import type { YAMLException } from 'js-yaml';

// The SKILL.md frontmatter rules follow the Agent Skills specification:
// https://agentskills.io/specification
// The repository's conventions are stricter in places. See
// docs/contributors/code/agents-and-skills.md.

// The repository's own skill catalog, and the skills that packages ship.
const SKILLS_GLOB = '{.agents/skills,packages/*/skills}/*';
const SKILL_FILE = 'SKILL.md';
const NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const NAME_MAX_LENGTH = 64;
const DESCRIPTION_MAX_LENGTH = 1024;

// The repository's skill conventions allow only these fields. See
// docs/contributors/code/agents-and-skills.md.
const ALLOWED_FIELDS = new Set( [ 'name', 'description' ] );

type SkillError = {
	/** 1-based line in SKILL.md the error points at. */
	line: number;
	/** What is wrong. */
	message: string;
};

/**
 * Finds comments that silently cut off a plain (unquoted) field value.
 *
 * In a plain scalar, a "#" after a space or tab starts a comment, so
 * `description: Use for #tags` loads as "Use for" and still parses.
 * Quoted values and `|` or `>` block scalars keep "#" as text.
 *
 * @param frontmatterLines Lines between the "---" delimiters.
 * @return Each field cut off, with the frontmatter line index of the comment.
 */
function findTrailingComments( frontmatterLines: string[] ) {
	const found: { field: string; index: number }[] = [];
	let plainField: string | null = null;

	frontmatterLines.forEach( ( line, index ) => {
		const fieldMatch = line.match( /^([^\s#][^:]*):(?:[ \t]+(.*))?$/ );

		if ( fieldMatch ) {
			const [ , field, value = '' ] = fieldMatch;
			plainField = value === '' || /^['"|>]/.test( value ) ? null : field;
			if ( plainField && /[ \t]#/.test( value ) ) {
				found.push( { field, index } );
				plainField = null;
			}
			return;
		}

		// A continuation line of a plain value, such as a folded description.
		if ( plainField && /^[ \t]/.test( line ) ) {
			if ( /(?:^|[ \t])#/.test( line.trim() ) ) {
				found.push( { field: plainField, index } );
				plainField = null;
			}
			return;
		}

		plainField = null;
	} );

	return found;
}

/**
 * Validates the frontmatter of one SKILL.md file.
 *
 * @param options               Validation options.
 * @param options.directoryName Name of the skill's directory.
 * @param options.source        Contents of SKILL.md.
 * @return The errors found, or an empty array.
 */
export function validateSkill( {
	directoryName,
	source,
}: {
	directoryName: string;
	source: string;
} ): SkillError[] {
	const lines = source.replace( /^\uFEFF/, '' ).split( /\r?\n/ );

	if ( lines[ 0 ] !== '---' ) {
		return [
			{
				line: 1,
				message:
					'SKILL.md must start with YAML frontmatter: a "---" line, the fields, and a closing "---" line.',
			},
		];
	}

	const closingIndex = lines.indexOf( '---', 1 );
	if ( closingIndex === -1 ) {
		return [
			{
				line: 1,
				message: 'The frontmatter has no closing "---" line.',
			},
		];
	}

	const frontmatterLines = lines.slice( 1, closingIndex );
	// Frontmatter starts on line 2 of the file.
	const toFileLine = ( frontmatterIndex: number ) => frontmatterIndex + 2;
	const lineOf = ( field: string ) => {
		const index = frontmatterLines.findIndex( ( line ) =>
			line.startsWith( `${ field }:` )
		);
		return index === -1 ? 1 : toFileLine( index );
	};

	let frontmatter: unknown;
	try {
		frontmatter = load( frontmatterLines.join( '\n' ) );
	} catch ( caughtError ) {
		const error = caughtError as YAMLException;
		const reason = error.reason ?? error.message;
		// An unquoted value that contains ": " is the usual cause, and the
		// parser's own wording does not point at it.
		const hint = reason.includes( 'bad indentation of a mapping entry' )
			? ' If the value contains ": ", wrap the whole value in quotes.'
			: '';
		return [
			{
				line: toFileLine( error.mark?.line ?? -1 ),
				message: `The frontmatter is not valid YAML: ${ reason }.${ hint }`,
			},
		];
	}

	if (
		! frontmatter ||
		typeof frontmatter !== 'object' ||
		Array.isArray( frontmatter )
	) {
		return [
			{
				line: 1,
				message:
					'The frontmatter must be a set of "key: value" fields.',
			},
		];
	}

	const errors = findTrailingComments( frontmatterLines ).map(
		( { field, index } ) => ( {
			line: toFileLine( index ),
			message: `The "${ field }" value is cut off at " #", which starts a YAML comment. Wrap the whole value in quotes to keep the text after it.`,
		} )
	);

	for ( const field of Object.keys( frontmatter ) ) {
		if ( ! ALLOWED_FIELDS.has( field ) ) {
			errors.push( {
				line: lineOf( field ),
				message: `Unknown field "${ field }". Allowed fields: ${ [
					...ALLOWED_FIELDS,
				].join( ', ' ) }.`,
			} );
		}
	}

	const { name, description } = frontmatter as {
		name?: unknown;
		description?: unknown;
	};

	if ( typeof name !== 'string' || name === '' ) {
		errors.push( {
			line: lineOf( 'name' ),
			message: 'The "name" field is required and must be a string.',
		} );
	} else {
		if ( ! NAME_PATTERN.test( name ) ) {
			errors.push( {
				line: lineOf( 'name' ),
				message: `"name" must use lowercase letters, numbers, and single hyphens, such as "my-skill". Found "${ name }".`,
			} );
		}
		if ( name.length > NAME_MAX_LENGTH ) {
			errors.push( {
				line: lineOf( 'name' ),
				message: `"name" must be ${ NAME_MAX_LENGTH } characters or fewer. Found ${ name.length }.`,
			} );
		}
		if ( name !== directoryName ) {
			errors.push( {
				line: lineOf( 'name' ),
				message: `"name" must match the skill's directory name. Found "${ name }" in "${ directoryName }".`,
			} );
		}
	}

	if ( typeof description !== 'string' || description.trim() === '' ) {
		errors.push( {
			line: lineOf( 'description' ),
			message:
				'The "description" field is required and must be a string.',
		} );
	} else {
		if ( /[\r\n]/.test( description.trim() ) ) {
			errors.push( {
				line: lineOf( 'description' ),
				message:
					'"description" must be a single line. Agents match skills against it as one sentence or two.',
			} );
		}
		if ( description.length > DESCRIPTION_MAX_LENGTH ) {
			errors.push( {
				line: lineOf( 'description' ),
				message: `"description" must be ${ DESCRIPTION_MAX_LENGTH } characters or fewer. Found ${ description.length }.`,
			} );
		}
	}

	return errors;
}

/**
 * Validates every skill in the repository: the `.agents/skills` catalog, and
 * the skills that packages ship in `packages/<package>/skills`.
 *
 * @param options                Validation options.
 * @param options.repositoryRoot Repository root directory.
 * @return The errors found, with the file each is in.
 */
export async function validateSkills( {
	repositoryRoot,
}: {
	repositoryRoot: string;
} ) {
	const errors: ( SkillError & { file: string } )[] = [];

	// The glob skips names that start with ".", so hidden files are ignored.
	for await ( const entry of glob( SKILLS_GLOB, {
		cwd: repositoryRoot,
		withFileTypes: true,
	} ) ) {
		const relativeDirectory = path
			.relative(
				repositoryRoot,
				path.join( entry.parentPath, entry.name )
			)
			.split( path.sep )
			.join( path.posix.sep );

		if ( ! entry.isDirectory() ) {
			errors.push( {
				file: relativeDirectory,
				line: 1,
				message: `Each skill must be a directory with a ${ SKILL_FILE } file.`,
			} );
			continue;
		}

		const file = path.posix.join( relativeDirectory, SKILL_FILE );
		let source;
		try {
			source = await readFile(
				path.join( repositoryRoot, file ),
				'utf8'
			);
		} catch ( error ) {
			if (
				! ( error instanceof Error && 'code' in error ) ||
				error.code !== 'ENOENT'
			) {
				throw error;
			}
			errors.push( {
				file,
				line: 1,
				message: `Missing ${ SKILL_FILE }.`,
			} );
			continue;
		}

		for ( const skillError of validateSkill( {
			directoryName: entry.name,
			source,
		} ) ) {
			errors.push( { file, ...skillError } );
		}
	}

	// The glob returns entries in no set order.
	return errors.sort(
		( a, b ) => a.file.localeCompare( b.file ) || a.line - b.line
	);
}

async function runValidateSkills() {
	const errors = await validateSkills( {
		repositoryRoot: path.resolve(
			path.dirname( fileURLToPath( import.meta.url ) ),
			'../..'
		),
	} );

	if ( errors.length ) {
		for ( const { file, line, message } of errors ) {
			console.error( `${ file }:${ line }: ${ message }` );
		}
		console.error(
			`\nFound ${ errors.length } problem(s) in the skill directories.`
		);
		process.exitCode = 1;
		return;
	}

	console.log( 'All skills are valid.' );
}

if (
	process.argv[ 1 ] &&
	import.meta.url === pathToFileURL( process.argv[ 1 ] ).href
) {
	runValidateSkills().catch( ( error ) => {
		console.error( error.message );
		process.exitCode = 1;
	} );
}
