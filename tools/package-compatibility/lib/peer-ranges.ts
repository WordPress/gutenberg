import { isDeepStrictEqual } from 'node:util';
import semver from 'semver';
import { readAllowlist } from './allowlist.ts';
import type { Allowlist, AllowlistedPath, SkippedPath } from './allowlist.ts';
import {
	dependencyName,
	isWordPressPackageName,
} from './analysis/module-resolution.ts';
import { readPackageImports } from './analysis/package-imports.ts';
import type { ArtifactStore } from './npm-artifacts.ts';
import {
	checkDependencyRelease,
	checkDependencyReleases,
} from './release-checks.ts';
import type { ReleaseCheck, RequiredExports } from './release-checks.ts';

type DependencyReport = {
	name: string;
	declaredRange?: string;
	existingPeerRange?: string;
	requires: RequiredExports[];
	checked: ReleaseCheck[];
	status: 'verified' | 'incompatible' | 'unverified';
	minimumVerified?: string;
	suggestedPeerRange?: string;
	reason?: string;
};
export type PackageVersion = { name: string; version: string };

type AllowlistIssue = AllowlistedPath & {
	status: 'unmatched' | 'unnecessary';
};

export type PackageReport = PackageVersion & {
	dependencies: DependencyReport[];
	skippedPaths?: SkippedPath[];
	staleAllowlist?: AllowlistIssue[];
};

type PackageImports = ReturnType< typeof readPackageImports >[ 'requirements' ];

export async function checkPeerRanges(
	store: ArtifactStore,
	{ name, version }: PackageVersion,
	{
		bundledRequests,
		allowlist = readAllowlist(),
	}: { bundledRequests: ReadonlySet< string >; allowlist?: Allowlist }
): Promise< PackageReport > {
	const bundled = await store.package( name, version );
	const manifest = bundled.manifest;
	const direct = {
		...manifest.dependencies,
		...manifest.optionalDependencies,
	};
	const peers = manifest.peerDependencies ?? {};
	const dependencies = new Set(
		[ ...Object.keys( direct ), ...Object.keys( peers ) ].filter(
			isWordPressPackageName
		)
	);
	const paths = allowlist.get( name );
	if ( ! dependencies.size && ! paths?.size ) {
		return { name, version, dependencies: [] };
	}
	const scanImports = ( entries: Allowlist ) =>
		readPackageImports(
			bundled.directory,
			manifest,
			dependencies,
			bundledRequests,
			entries
		);
	const { requirements: imports, skippedPaths } = scanImports( allowlist );
	const staleAllowlist = paths?.size
		? await findStaleAllowlistEntries(
				store,
				name,
				paths,
				imports,
				skippedPaths,
				scanImports
			)
		: [];
	const results: DependencyReport[] = [];
	for ( const [
		dependency,
		{ requires, unknown },
	] of getDependencyRequirements( imports ) ) {
		const result: DependencyReport = {
			name: dependency,
			declaredRange: direct[ dependency ],
			existingPeerRange: peers[ dependency ],
			requires,
			checked: [],
			status: 'unverified',
		};
		results.push( result );
		if ( unknown ) {
			result.reason =
				'The bundle uses private APIs, side effects, or an import whose required exports could not be determined statically.';
			continue;
		}
		try {
			result.checked = await checkDependencyReleases(
				store,
				dependency,
				result.requires
			);
			summarizeReleases( result );
		} catch ( error ) {
			result.reason =
				error instanceof Error ? error.message : String( error );
		}
	}
	return {
		name,
		version,
		dependencies: results,
		...( skippedPaths.length > 0 && { skippedPaths } ),
		...( staleAllowlist.length > 0 && { staleAllowlist } ),
	};
}

function getDependencyRequirements( imports: PackageImports ) {
	const dependencies = new Map<
		string,
		{ requires: RequiredExports[]; unknown: boolean }
	>();
	for ( const [ request, requirement ] of imports ) {
		const name = dependencyName( request );
		if ( ! name ) {
			continue;
		}
		const dependency = dependencies.get( name ) ?? {
			requires: [],
			unknown: false,
		};
		dependency.requires.push( {
			request,
			names: [ ...requirement.names ].sort(),
			...( requirement.privateMembers?.size && {
				privateMembers: [ ...requirement.privateMembers ].sort(),
			} ),
		} );
		dependency.unknown ||=
			requirement.unknown ||
			( ! requirement.names.size && ! requirement.privateMembers?.size );
		dependencies.set( name, dependency );
	}
	return [ ...dependencies ].sort( ( [ first ], [ second ] ) =>
		first.localeCompare( second )
	);
}

async function findStaleAllowlistEntries(
	store: ArtifactStore,
	name: string,
	paths: ReadonlyMap< string, string >,
	imports: PackageImports,
	skippedPaths: SkippedPath[],
	scanImports: (
		allowlist: Allowlist
	) => ReturnType< typeof readPackageImports >
): Promise< AllowlistIssue[] > {
	const issues: AllowlistIssue[] = [];
	const matched = new Set(
		skippedPaths.map( ( entry ) => entry.relativePath )
	);
	for ( const [ relativePath, reason ] of paths ) {
		const entry = { package: name, relativePath, reason };
		if ( ! matched.has( relativePath ) ) {
			issues.push( { ...entry, status: 'unmatched' } );
			continue;
		}
		const remaining = new Map( paths );
		remaining.delete( relativePath );
		let restored: PackageImports;
		try {
			restored = scanImports(
				new Map( [ [ name, remaining ] ] )
			).requirements;
		} catch {
			// An unresolved module request in the restored code can block the import scan.
			continue;
		}
		const changed = new Map(
			[ ...restored ].filter(
				( [ request, requirement ] ) =>
					! isDeepStrictEqual( imports.get( request ), requirement )
			)
		);
		if ( await canCheckLatestProviders( store, changed ) ) {
			issues.push( { ...entry, status: 'unnecessary' } );
		}
	}
	return issues;
}

async function canCheckLatestProviders(
	store: ArtifactStore,
	imports: PackageImports
) {
	const dependencies = getDependencyRequirements( imports );
	if ( dependencies.some( ( [ , { unknown } ] ) => unknown ) ) {
		return false;
	}
	for ( const [ name, { requires } ] of dependencies ) {
		const { versions } = await store.registry( name );
		const latest = semver.maxSatisfying( Object.keys( versions ), '*' );
		if ( ! latest ) {
			return false;
		}
		const result = await checkDependencyRelease(
			store,
			name,
			latest,
			requires
		);
		if ( result.status === 'unverified' ) {
			return false;
		}
	}
	return true;
}

function summarizeReleases( result: DependencyReport ) {
	const first = result.checked.findIndex(
		( check ) => check.status === 'pass'
	);
	if ( first === -1 ) {
		if (
			result.checked.length &&
			result.checked.every( ( check ) => check.status === 'fail' )
		) {
			result.status = 'incompatible';
			result.reason =
				'None of the stable releases provide all required APIs.';
		} else {
			result.reason =
				'Could not verify a stable release that provides all required APIs.';
		}
		return;
	}
	const ranges = [];
	for ( let index = first; index < result.checked.length; index++ ) {
		if ( result.checked[ index ].status !== 'pass' ) {
			continue;
		}
		const lower = result.checked[ index ].version;
		while ( result.checked[ index + 1 ]?.status === 'pass' ) {
			index++;
		}
		const upper = result.checked[ index ].version;
		ranges.push( lower === upper ? lower : `>=${ lower } <=${ upper }` );
	}
	result.minimumVerified = result.checked[ first ].version;
	result.suggestedPeerRange = ranges.join( ' || ' );
	if (
		result.checked
			.slice( 0, first )
			.some( ( check ) => check.status === 'unverified' )
	) {
		result.reason =
			'An older release could not be checked. This is the oldest verified version.';
	} else {
		result.status = 'verified';
	}
}
