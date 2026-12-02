import semver from 'semver';
import { resolvePackageEntry } from './analysis/module-resolution.ts';
import { readPackageExports } from './analysis/package-exports.ts';
import { readLockedMembers } from './analysis/private-apis-lock.ts';
import type { ArtifactStore } from './npm-artifacts.ts';

export type RequiredExports = {
	request: string;
	names: string[];
	privateMembers?: string[];
};

export type ReleaseCheck = {
	version: string;
	status: 'pass' | 'fail' | 'unverified';
	reason?: string;
};

export async function checkDependencyReleases(
	store: ArtifactStore,
	dependency: string,
	requires: RequiredExports[]
): Promise< ReleaseCheck[] > {
	const packument = await store.registry( dependency );
	const versions = Object.keys( packument.versions )
		.filter(
			( version ) =>
				semver.valid( version ) && ! semver.prerelease( version )
		)
		.sort( semver.compare );
	const checked: ReleaseCheck[] = [];
	const batchSize = 8;
	for ( let offset = 0; offset < versions.length; offset += batchSize ) {
		const batch = versions.slice( offset, offset + batchSize );
		const checks = await Promise.all(
			batch.map( ( version ) =>
				checkDependencyRelease( store, dependency, version, requires )
			)
		);
		checked.push( ...checks );
	}
	return checked;
}

export async function checkDependencyRelease(
	store: ArtifactStore,
	dependency: string,
	version: string,
	requires: RequiredExports[]
): Promise< ReleaseCheck > {
	try {
		let artifact;
		for ( const { request, names, privateMembers } of requires ) {
			artifact ??= await store.package( dependency, version );
			const exported = names.length
				? readPackageExports(
						artifact.directory,
						artifact.manifest,
						request
					)
				: undefined;
			const privateEntry =
				privateMembers &&
				resolvePackageEntry(
					artifact.directory,
					artifact.manifest,
					request
				);
			if (
				( names.length && ! exported ) ||
				( privateMembers && ! privateEntry )
			) {
				return {
					version,
					status: 'fail',
					reason: `Missing JavaScript entrypoint ${ request }.`,
				};
			}
			const missing = names.filter( ( name ) => ! exported?.has( name ) );
			if ( missing.length ) {
				return {
					version,
					status: 'fail',
					reason: `${ request } is missing ${ missing.join( ', ' ) }.`,
				};
			}
			if ( privateMembers && privateEntry ) {
				const locked = readLockedMembers(
					artifact.directory,
					privateEntry
				);
				const missingMembers = privateMembers.filter(
					( name ) => ! locked.has( name )
				);
				if ( missingMembers.length ) {
					return {
						version,
						status: 'fail',
						reason: `${ request } does not register ${ missingMembers.join( ', ' ) } in its lock() call.`,
					};
				}
			}
		}
		return { version, status: 'pass' };
	} catch ( error ) {
		return {
			version,
			status: 'unverified',
			reason: error instanceof Error ? error.message : String( error ),
		};
	}
}
