import fs from 'node:fs';
import path from 'node:path';
import { load } from 'js-yaml';
import semver from 'semver';
import { loadChangieConfig } from './config.ts';

export interface Fragment {
	project: string;
	kind: string;
	body: string;
	time?: unknown;
	custom?: { PR: string | number };
}

interface ValidationOptions {
	pr?: string;
	requirePr?: string;
	project?: string;
	changedPaths?: ReadonlySet< string >;
}

/**
 * Parse and validate a fragment once so all consumers use the same rules.
 *
 * @param filePath Fragment path for diagnostics.
 * @param content  YAML source.
 * @param options  Validation options.
 * @param repoRoot Repository root.
 * @return Validation errors and the parsed fragment when valid.
 */
export function parseFragment(
	filePath: string,
	content: string,
	options: ValidationOptions = {},
	repoRoot = process.cwd()
): { errors: string[]; fragment?: Fragment } {
	const errors = [];
	let parsed;
	try {
		parsed = load( content );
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
	const { project, kind, body, custom } = data;
	const config = loadChangieConfig( repoRoot );
	const allowedKinds = ( config.kinds || [] ).map( ( item ) => item.label );
	const allowedProjects = config.projects.map( ( item ) => item.key );
	if ( typeof project !== 'string' || ! project.trim() ) {
		errors.push( `${ filePath }: missing required 'project' property.` );
	} else if ( ! allowedProjects.includes( project ) ) {
		errors.push(
			`${ filePath }: unknown project '${ project }'. Allowed projects: ${ allowedProjects.join( ', ' ) }`
		);
	}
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
	} else if (
		body
			.split( /\r?\n/ )
			.some( ( line ) => /^#{1,6}(?:\s|$)/.test( line.trimStart() ) )
	) {
		// Release version calculation scans rendered lines, including code examples.
		errors.push(
			`${ filePath }: body must not contain Markdown headings. Use paragraphs or nested lists; changelog sections are generated from the fragment kind.`
		);
	}
	const isCustomMap =
		custom && typeof custom === 'object' && ! Array.isArray( custom );
	if ( custom !== undefined && ! isCustomMap ) {
		errors.push( `${ filePath }: 'custom' must be a YAML mapping.` );
	}
	const pr = isCustomMap
		? ( custom as Record< string, unknown > ).PR
		: undefined;
	// Changie's interactive prompt stores an unanswered optional value as ''.
	const hasPr = pr !== undefined && pr !== '';
	const fragmentPr =
		typeof pr === 'string' || typeof pr === 'number'
			? String( pr ).trim()
			: '';
	if (
		hasPr &&
		( ! /^[1-9]\d*$/.test( fragmentPr ) ||
			! Number.isSafeInteger( Number( fragmentPr ) ) )
	) {
		errors.push(
			`${ filePath }: custom.PR must be a positive integer. Use the Gutenberg pull request number or omit the field.`
		);
	} else if ( options.requirePr && fragmentPr !== options.requirePr ) {
		errors.push(
			`${ filePath }: PR #${ fragmentPr } does not match required PR #${ options.requirePr }`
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
			...( hasPr ? { custom: { PR: fragmentPr } } : {} ),
		},
	};
}

/**
 * @param filePath Fragment path.
 * @param content  YAML source.
 * @param options  Validation options.
 * @param repoRoot Repository root.
 * @return Validation errors.
 */
export function validateFragment(
	filePath: string,
	content: string,
	options: ValidationOptions = {},
	repoRoot = process.cwd()
) {
	return parseFragment( filePath, content, options, repoRoot ).errors;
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
	const config = loadChangieConfig( repoRoot );
	const unreleasedDir = path.resolve(
		repoRoot,
		config.changesDir || '.changes',
		config.unreleasedDir || 'unreleased'
	);
	const files = fs.existsSync( unreleasedDir )
		? fs
				.readdirSync( unreleasedDir )
				.filter( ( file ) => file.endsWith( '.yaml' ) )
		: [];
	const allErrors = [];
	let matchedPr = false;
	let matchedPath = false;
	for ( const file of files ) {
		const filePath = path.join( unreleasedDir, file );
		const { errors, fragment } = parseFragment(
			filePath,
			fs.readFileSync( filePath, 'utf8' ),
			{},
			repoRoot
		);
		allErrors.push( ...errors );
		if (
			fragment &&
			( ! options.project || fragment.project === options.project )
		) {
			matchedPr ||= fragment.custom?.PR === options.requirePr;
			matchedPath ||= options.changedPaths?.has( filePath ) ?? false;
		}
	}
	if ( options.requirePr && ! matchedPr ) {
		allErrors.push(
			`No unreleased fragment found citing required PR #${ options.requirePr }` +
				( options.project ? ` for project '${ options.project }'` : '' )
		);
	}
	if ( options.changedPaths && ! matchedPath ) {
		allErrors.push(
			`No valid unreleased fragment was added or edited${ options.project ? ` for '${ options.project }'` : '' }. Add one with npm run changelog:add.`
		);
	}
	return allErrors;
}
