import fs from 'node:fs';
import path from 'node:path';
import { boolCoreTag, FAILSAFE_SCHEMA, load, nullCoreTag } from 'js-yaml';
import semver from 'semver';
import { loadChangieConfig } from './config.ts';

// Changie uses the original text in PR links. Numeric conversion would
// accept values such as 12345.0 and match them to a different URL.
export const fragmentSchema = FAILSAFE_SCHEMA.withTags(
	nullCoreTag,
	boolCoreTag
);

const isPrNumber = ( value: unknown ) =>
	typeof value === 'string' &&
	/^[1-9]\d*$/.test( value ) &&
	Number.isSafeInteger( Number( value ) );

export interface Fragment {
	project: string;
	kind: string;
	body: string;
	time?: unknown;
	custom?: { PR: string; RelatedPRs?: string };
}

interface ValidationOptions {
	/** Git status of each added or edited fragment, keyed by absolute path. */
	changedPaths?: ReadonlyMap< string, string >;
	requirePr?: string;
	project?: string;
}

/**
 * Parse and validate a fragment once so all consumers use the same rules.
 *
 * @param filePath Fragment path for diagnostics.
 * @param content  YAML source.
 * @param repoRoot Repository root.
 * @param config   Configuration, including any project being migrated.
 * @param target   Optional project to check.
 * @return Validation errors and the parsed fragment when valid.
 */
export function parseFragment(
	filePath: string,
	content: string,
	repoRoot = process.cwd(),
	config = loadChangieConfig( repoRoot ),
	target?: string
): { errors: string[]; fragment?: Fragment } {
	const errors = [];
	let parsed;
	try {
		parsed = load( content, { schema: fragmentSchema } );
	} catch ( error ) {
		return {
			errors: [
				`${ filePath }: invalid YAML: ${ error instanceof Error ? error.message : String( error ) }`,
			],
		};
	}
	if ( ! parsed || typeof parsed !== 'object' || Array.isArray( parsed ) ) {
		return { errors: [ `${ filePath }: fragment must be a YAML object.` ] };
	}
	const data = parsed as Record< string, unknown >;
	const { project, kind, body } = data;
	const custom = data.custom ?? {};
	const allowedProjects = config.projects.map( ( item ) => item.key );
	// Skip another project's entries only when the owner is unambiguous.
	if (
		target &&
		typeof project === 'string' &&
		allowedProjects.includes( project ) &&
		project !== target
	) {
		return { errors: [] };
	}
	if ( typeof project !== 'string' || ! project.trim() ) {
		errors.push( `${ filePath }: missing required 'project' property.` );
	} else if ( ! allowedProjects.length ) {
		return {
			errors: [
				`${ filePath }: This branch has a fragment for '${ project }' but no projects in .changie.yaml. See "Migrating between package releases" in the package release guide.`,
			],
		};
	} else if ( ! allowedProjects.includes( project ) ) {
		errors.push(
			`${ filePath }: unknown project '${ project }'. Allowed projects: ${ allowedProjects.join( ', ' ) }`
		);
	}
	const allowedKinds = ( config.kinds || [] ).map( ( item ) => item.label );
	if ( typeof kind !== 'string' || ! kind.trim() ) {
		errors.push( `${ filePath }: missing required 'kind' property.` );
	} else if ( ! allowedKinds.includes( kind ) ) {
		errors.push(
			`${ filePath }: unknown kind '${ kind }'. Allowed kinds: ${ allowedKinds.join( ', ' ) }`
		);
	}
	if (
		kind === 'Stable Release' &&
		typeof project === 'string' &&
		allowedProjects.includes( project )
	) {
		const packagePath = path.join(
			repoRoot,
			'packages',
			project,
			'package.json'
		);
		try {
			const pkg = JSON.parse( fs.readFileSync( packagePath, 'utf8' ) );
			const version =
				typeof pkg?.version === 'string' && semver.valid( pkg.version );
			if ( ! version || semver.major( version ) !== 0 ) {
				errors.push(
					`${ filePath }: Stable Release requires a 0.x package version; '@wordpress/${ project }' has version '${ pkg?.version }'. Choose another kind for an already-stable package.`
				);
			}
		} catch ( error ) {
			errors.push(
				`${ filePath }: cannot check Stable Release eligibility using ${ packagePath }: ${ error instanceof Error ? error.message : String( error ) }`
			);
		}
	}
	if ( typeof body !== 'string' || ! body.trim() ) {
		errors.push( `${ filePath }: missing or empty 'body' description.` );
	} else {
		const lines = body.trim().split( /\r?\n/ );
		if (
			lines.some( ( line ) => /^#{1,6}(?:\s|$)/.test( line.trimStart() ) )
		) {
			errors.push(
				`${ filePath }: body must not contain Markdown headings. Changie adds the heading for each kind.`
			);
		} else if (
			lines
				.slice( 1 )
				.some(
					( line ) => ! line.trim() || ! /^(?: {4}|\t)/.test( line )
				)
		) {
			errors.push(
				`${ filePath }: body must form one list item. Indent continuation lines and nested bullets by four spaces, with no blank lines.`
			);
		}
	}
	if ( typeof custom !== 'object' || Array.isArray( custom ) ) {
		errors.push( `${ filePath }: 'custom' must be a YAML mapping.` );
	}
	const metadata = custom as Record< string, unknown >;
	const pr = metadata.PR ?? '';
	const related = metadata.RelatedPRs;
	const otherPrs = typeof related === 'string' ? related.split( ',' ) : [];
	if ( pr !== '' && ! isPrNumber( pr ) ) {
		errors.push(
			`${ filePath }: custom.PR must be a positive integer. Add the Gutenberg pull request number.`
		);
	}
	if (
		related !== undefined &&
		( ! pr ||
			! otherPrs.length ||
			otherPrs.some( ( id ) => ! isPrNumber( id ) ) ||
			new Set( [ pr, ...otherPrs ] ).size !== otherPrs.length + 1 )
	) {
		errors.push(
			`${ filePath }: Set custom.PR and list distinct additional PR numbers in custom.RelatedPRs, separated by commas.`
		);
	}
	if (
		errors.length ||
		typeof project !== 'string' ||
		typeof kind !== 'string' ||
		typeof body !== 'string'
	) {
		return { errors };
	}
	return {
		errors,
		fragment: {
			project,
			kind,
			body,
			time: data.time,
			...( typeof pr === 'string' &&
				pr && {
					custom: {
						PR: pr,
						...( typeof related === 'string' && {
							RelatedPRs: related,
						} ),
					},
				} ),
		},
	};
}

/**
 * @param repoRoot Repository root.
 * @param project  Optional project to check.
 * @return Valid fragments and any errors.
 */
export function readFragments( repoRoot: string, project?: string ) {
	const config = loadChangieConfig( repoRoot );
	const unreleasedDir = path.resolve(
		repoRoot,
		config.changesDir || '.changes',
		config.unreleasedDir || 'unreleased'
	);
	const files = fs.existsSync( unreleasedDir )
		? fs.readdirSync( unreleasedDir, {
				recursive: true,
				withFileTypes: true,
			} )
		: [];
	const errors: string[] = [];
	const fragments: Array< Fragment & { filePath: string } > = [];
	for ( const file of files ) {
		if ( file.isDirectory() || ! /\.ya?ml$/i.test( file.name ) ) {
			continue;
		}
		const filePath = path.join( file.parentPath, file.name );
		const result = parseFragment(
			filePath,
			fs.readFileSync( filePath, 'utf8' ),
			repoRoot,
			config,
			project
		);
		errors.push( ...result.errors );
		if ( ! result.fragment ) {
			continue;
		}
		// Changie only reads .yaml files directly in the pending directory.
		if (
			file.parentPath !== unreleasedDir ||
			! file.name.endsWith( '.yaml' )
		) {
			errors.push(
				`${ filePath }: Save the fragment directly in ${ unreleasedDir } with a .yaml extension.`
			);
		} else {
			fragments.push( { ...result.fragment, filePath } );
		}
	}
	return { fragments, errors };
}

/**
 * @param options  Validation options.
 * @param repoRoot Repository root.
 * @return Validation errors.
 */
export function validateAllFragments(
	options: ValidationOptions = {},
	repoRoot = process.cwd()
) {
	const { requirePr, project, changedPaths } = options;
	const { fragments, errors } = readFragments( repoRoot, project );
	if (
		changedPaths &&
		! fragments.some( ( { filePath } ) => changedPaths.has( filePath ) )
	) {
		errors.push(
			`No valid unreleased fragment was added or edited for '${ project }'. Add one with npm run changelog:add.`
		);
	}
	if ( ! requirePr ) {
		return errors;
	}
	const citesPr = ( { custom }: Fragment ) =>
		custom?.PR === requirePr ||
		custom?.RelatedPRs?.split( ',' ).includes( requirePr );
	if ( changedPaths ) {
		// Editing an older note should preserve its original attribution.
		for ( const fragment of fragments ) {
			if (
				changedPaths.get( fragment.filePath ) === 'A' &&
				fragment.custom?.PR &&
				! citesPr( fragment )
			) {
				errors.push(
					`${ fragment.filePath }: This new note must cite PR #${ requirePr } in custom.PR or custom.RelatedPRs. To link it automatically, omit the PR fields.`
				);
			}
		}
	} else if ( ! fragments.some( citesPr ) ) {
		errors.push(
			`No unreleased fragment found citing required PR #${ requirePr }` +
				( project ? ` for project '${ project }'` : '' )
		);
	}
	return errors;
}
