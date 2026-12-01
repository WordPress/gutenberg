import {
	dependencyName,
	isWordPressPackageName,
} from './analysis/module-resolution.ts';
import { readPackageImports } from './analysis/package-imports.ts';
import type { ArtifactStore } from './npm-artifacts.ts';
import { checkDependencyReleases } from './release-checks.ts';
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

export type PackageReport = PackageVersion & {
	dependencies: DependencyReport[];
};

export async function checkPeerRanges(
	store: ArtifactStore,
	{ name, version }: PackageVersion,
	{ bundledRequests }: { bundledRequests: ReadonlySet< string > }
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
	if ( ! dependencies.size ) {
		return { name, version, dependencies: [] };
	}
	const imports = readPackageImports(
		bundled.directory,
		manifest,
		dependencies,
		bundledRequests
	);
	const results: DependencyReport[] = [];
	for ( const dependency of [ ...dependencies ].sort() ) {
		const used = [ ...imports ].filter(
			( [ request ] ) => dependencyName( request ) === dependency
		);
		if ( ! used.length ) {
			continue;
		}
		const result: DependencyReport = {
			name: dependency,
			declaredRange: direct[ dependency ],
			existingPeerRange: peers[ dependency ],
			requires: used.map( ( [ request, requirement ] ) => ( {
				request,
				names: [ ...requirement.names ].sort(),
			} ) ),
			checked: [],
			status: 'unverified',
		};
		results.push( result );
		if (
			used.some(
				( [ , requirement ] ) =>
					requirement.unknown ||
					! requirement.names.size ||
					requirement.names.has( 'privateApis' ) ||
					requirement.names.has(
						'__dangerousOptInToUnstableAPIsOnlyForCoreModules'
					)
			)
		) {
			// WIP: Mark this dependency as using private APIs or otherwise unverifiable exports. This will be fixed in another PR.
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
	return { name, version, dependencies: results };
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
