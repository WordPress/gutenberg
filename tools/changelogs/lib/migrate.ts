import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { dump, load } from 'js-yaml';
import semver from 'semver';
import { parseFragment } from './validate.ts';
import { loadChangieConfig } from './config.ts';
import { checkGeneratedChangelogs } from './release.ts';
import {
	loadUnreleasedFragments,
	previewUnreleasedFragments,
} from './preview.ts';

export interface UnreleasedEntry {
	kind: string;
	body: string;
	pr: number;
	relatedPRs: number[];
}

const HEADER =
	'<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->\n\n';

/**
 * @param packageName Package name or package directory.
 * @return Package directory name within packages/ and .changes/.
 */
function packageKey( packageName: string ) {
	const key = packageName.replace( /^(@wordpress|packages)\//, '' );
	if ( ! /^[a-z0-9][a-z0-9-]*$/.test( key ) ) {
		throw new Error( `Invalid package name: ${ packageName }` );
	}
	return key;
}

/**
 * Read pending notes only. Keep all previously published Markdown together,
 * including old versions that use a different heading or list format.
 *
 * @param content Full content of CHANGELOG.md.
 * @return Released baseline and entries to migrate.
 */
export function parseChangelogContent( content: string ) {
	const published = /^##[ \t]+(\d+\.\d+\.\d+(?:-[a-zA-Z0-9.]+)?)\b/m.exec(
		content
	);
	const pending = content.slice( 0, published?.index );
	const heading = /^##[ \t]+Unreleased[ \t]*\r?$/im.exec( pending );
	if ( ! heading && ! published ) {
		throw new Error(
			'Expected an Unreleased or version heading in CHANGELOG.md.'
		);
	}
	const notes = heading
		? pending.slice( heading.index + heading[ 0 ].length )
		: '';
	const unreleasedEntries: UnreleasedEntry[] = [];
	let currentKind = '';
	let hasPromotion = false;
	for ( const section of notes.split( /\r?\n(?=###\s|-[ \t])/ ) ) {
		const entry = section.trimEnd();
		if ( ! entry ) {
			continue;
		}
		if ( entry.trim() === 'Note: This package is now a stable release.' ) {
			hasPromotion = true;
			continue;
		}
		if ( /^###[ \t]+[^\r\n]+$/.test( entry ) ) {
			currentKind = entry.replace( /^###\s+/, '' ).trim();
			hasPromotion ||= currentKind === 'Stable Release';
			continue;
		}
		if ( ! /^-[ \t]+/.test( entry ) ) {
			throw new Error(
				`Cannot migrate ${ entry.trim() }. Use a bullet with a PR link.`
			);
		}
		const fullBullet = entry.replace( /^-\s+/, '' );
		// The parent entry ends before its nested bullets.
		const citation = fullBullet.match(
			/\s+\((\[#\d+\].*)\)\.?(?=\r?\n[ \t]+(?:[-+*]|\d+[.)])[ \t]+|$)/
		);
		if ( ! citation || ! currentKind ) {
			throw new Error(
				`Cannot migrate entry without a category and trailing PR link: ${ fullBullet }`
			);
		}
		const ids = citation[ 1 ].split( /,\s*/ ).map( ( link ) => {
			const match = link.match(
				/^\[#([1-9]\d*)\]\(https:\/\/github\.com\/WordPress\/gutenberg\/pull\/\1\)$/
			);
			if ( ! match ) {
				throw new Error( `Invalid PR link in ${ fullBullet }` );
			}
			return Number( match[ 1 ] );
		} );
		unreleasedEntries.push( {
			kind: currentKind,
			body: fullBullet.replace( citation[ 0 ], '' ).trim(),
			pr: ids[ ids.length - 1 ],
			relatedPRs: ids.slice( 0, -1 ),
		} );
	}
	if (
		hasPromotion &&
		! unreleasedEntries.some( ( entry ) => entry.kind === 'Stable Release' )
	) {
		throw new Error(
			'Add a Stable Release bullet with a PR link before migrating.'
		);
	}
	return {
		hasUnreleased: Boolean( heading ),
		unreleasedEntries,
		version: published?.[ 1 ],
		baseline: published ? content.slice( published.index ) : '',
	};
}

/**
 * Collect a migration's old files before making changes.
 *
 * @param history Directory containing the previous baseline.
 * @param pending Directory containing fragments for all projects.
 * @param project Project being refreshed.
 * @return Paths to replace.
 */
function projectFiles( history: string, pending: string, project: string ) {
	const files = fs.existsSync( history )
		? fs
				.readdirSync( history )
				.filter( ( name ) => name.endsWith( '.md' ) )
				.map( ( name ) => path.join( history, name ) )
		: [];
	if ( fs.existsSync( pending ) ) {
		for ( const name of fs.readdirSync( pending ) ) {
			if ( ! name.endsWith( '.yaml' ) ) {
				continue;
			}
			const file = path.join( pending, name );
			const data = load( fs.readFileSync( file, 'utf8' ) ) as {
				project?: string;
			} | null;
			if ( data?.project === project ) {
				files.push( file );
			}
		}
	}
	return files;
}

/**
 * Migrates a package's CHANGELOG.md to Changie version files and fragments.
 *
 * @param packageName Package directory name (e.g. 'components' or 'ui').
 * @param repoRoot    Path to Gutenberg repository root.
 * @param dryRun      If true, does not write changes to disk.
 * @param cleanFirst  If true, deletes existing Changie artifacts for this package before migrating.
 * @return Summary of migration actions.
 */
export function migratePackageToChangie(
	packageName: string,
	repoRoot: string = process.cwd(),
	dryRun: boolean = false,
	cleanFirst: boolean = false
) {
	const normalized = packageKey( packageName );
	const changelogPath = path.resolve(
		repoRoot,
		'packages',
		normalized,
		'CHANGELOG.md'
	);
	if ( ! fs.existsSync( changelogPath ) ) {
		throw new Error( `CHANGELOG.md not found at ${ changelogPath }` );
	}

	const content = fs.readFileSync( changelogPath, 'utf8' );
	const { baseline, version, hasUnreleased, unreleasedEntries } =
		parseChangelogContent( content );
	const changieConfig = loadChangieConfig( repoRoot );
	const changesDir = path.resolve(
		repoRoot,
		changieConfig.changesDir || '.changes'
	);
	const projectChangesDir = path.join( changesDir, normalized );
	const existing = fs.existsSync( projectChangesDir )
		? fs.readdirSync( projectChangesDir )
		: [];
	if ( existing.length && ( ! cleanFirst || existing.length > 1 ) ) {
		throw new Error(
			`${ normalized } already has Changie history. Use --update only for an in-progress migration with a single baseline.`
		);
	}
	// A generated file has no Unreleased heading. A manual file with an
	// empty heading may contain a newer release that we must import.
	if ( cleanFirst && ! hasUnreleased ) {
		throw new Error(
			`--update needs the manual changelog with its ## Unreleased heading. Restore packages/${ normalized }/CHANGELOG.md from trunk and retry.`
		);
	}

	const unreleasedDir = path.join(
		changesDir,
		changieConfig.unreleasedDir || 'unreleased'
	);
	const operations: Array< {
		type: string;
		path: string;
		content?: string;
	} > = [];

	// 1. Create a single baseline version file containing all historical versions
	// named after the latest release, matching Changie's backup migration guide.
	if ( version ) {
		operations.push( {
			type: 'write-version',
			path: path.join( projectChangesDir, `${ version }.md` ),
			content: baseline,
		} );
	}

	// Initial migrations run before registering the new package.
	const config = {
		...changieConfig,
		projects: [
			...changieConfig.projects,
			{ key: normalized, label: normalized, changelog: changelogPath },
		],
	};
	// 2. Match Changie's PACKAGE__KIND__RANDOM.yaml authoring format.
	// Changie sorts each kind by time. Avoid ties within a clock tick so
	// random filenames cannot change the order of the original bullets.
	const firstTime = Date.now() - unreleasedEntries.length;
	for ( const [ index, entry ] of unreleasedEntries.entries() ) {
		const safeKind = entry.kind.toLowerCase().replace( /\s+/g, '-' );
		const suffix = randomUUID().replaceAll( '-', '' ).slice( 0, 12 );
		const filename = `${ normalized }__${ safeKind }__${ suffix }.yaml`;
		const fragmentData = {
			project: normalized,
			kind: entry.kind,
			body: entry.body,
			time: new Date( firstTime + index ).toISOString(),
			custom: {
				PR: String( entry.pr ),
				...( entry.relatedPRs.length && {
					RelatedPRs: entry.relatedPRs.join( ',' ),
				} ),
			},
		};
		const fragmentPath = path.join( unreleasedDir, filename );
		const yaml = dump( fragmentData );
		const { errors } = parseFragment(
			fragmentPath,
			yaml,
			repoRoot,
			config
		);
		if ( errors.length ) {
			throw new Error( errors.join( '\n' ) );
		}
		operations.push( {
			type: 'write-fragment',
			path: fragmentPath,
			content: yaml,
		} );
	}

	// 3. Assemble clean CHANGELOG.md without Unreleased section
	const cleanChangelog = HEADER + baseline;

	operations.push( {
		type: 'update-changelog',
		path: changelogPath,
		content: cleanChangelog.trim() + '\n',
	} );

	const obsolete = cleanFirst
		? projectFiles( projectChangesDir, unreleasedDir, normalized )
		: [];
	if ( ! dryRun ) {
		for ( const file of obsolete ) {
			fs.unlinkSync( file );
		}
		fs.mkdirSync( projectChangesDir, { recursive: true } );
		fs.mkdirSync( unreleasedDir, { recursive: true } );

		for ( const op of operations ) {
			if ( op.content ) {
				fs.writeFileSync( op.path, op.content, 'utf8' );
			}
		}
	}

	return {
		packageName: normalized,
		versionsCreated: version ? 1 : 0,
		fragmentsCreated: unreleasedEntries.length,
		operations,
	};
}

/**
 * Restores pending entries above the verified published history.
 *
 * @param packageName Package directory name (e.g. 'components' or 'ui').
 * @param repoRoot    Path to Gutenberg repository root.
 * @param dryRun      If true, does not write changes to disk.
 * @return Summary of rollback actions.
 */
export function rollbackPackageFromChangie(
	packageName: string,
	repoRoot: string = process.cwd(),
	dryRun: boolean = false
) {
	const normalized = packageKey( packageName );
	const changieConfig = loadChangieConfig( repoRoot );
	const changesDir = path.resolve(
		repoRoot,
		changieConfig.changesDir || '.changes'
	);
	const projectChangesDir = path.resolve( changesDir, normalized );

	const project = changieConfig.projects.find(
		( { key } ) => key === normalized
	);
	if ( ! project || ! fs.existsSync( projectChangesDir ) ) {
		throw new Error(
			`No Changie project or version directory found for ${ normalized }`
		);
	}

	// Reuse Changie's ordering only after verifying that no history will be lost.
	checkGeneratedChangelogs( repoRoot );
	const changelogPath = path.resolve( repoRoot, project.changelog );
	const entries = fs.readdirSync( projectChangesDir, {
		withFileTypes: true,
	} );
	const versionFiles = entries.filter(
		( file ) =>
			file.isFile() &&
			file.name.endsWith( '.md' ) &&
			semver.valid( path.basename( file.name, '.md' ) )
	);
	const changelog = fs.readFileSync( changelogPath, 'utf8' );
	const published =
		changelog.trim() === HEADER.trim()
			? ''
			: parseChangelogContent( changelog ).baseline;
	const fragments = loadUnreleasedFragments( repoRoot, normalized );
	const unlinked = fragments.find( ( { custom } ) => ! custom?.PR );
	if ( unlinked ) {
		throw new Error(
			`Set custom.PR in ${ unlinked.filePath } before restoring the manual changelog.`
		);
	}
	const unreleased = fragments.length
		? previewUnreleasedFragments( normalized, repoRoot )
		: '## Unreleased\n';

	if ( ! dryRun ) {
		const output = HEADER + unreleased + '\n' + published;
		fs.writeFileSync( changelogPath, output.trim() + '\n', 'utf8' );
		for ( const file of versionFiles ) {
			fs.unlinkSync( path.join( projectChangesDir, file.name ) );
		}
		if ( entries.length === versionFiles.length ) {
			fs.rmdirSync( projectChangesDir );
		}
		for ( const { filePath } of fragments ) {
			fs.unlinkSync( filePath );
		}
	}

	return {
		packageName: normalized,
		versionsRestored: versionFiles.length,
		fragmentsRestored: fragments.length,
	};
}
