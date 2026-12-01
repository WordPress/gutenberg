import semver from 'semver';
import {
	readPackageExports,
	readPackagePrivateMembers,
} from './analysis/package-exports.ts';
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
				checkVersion( store, dependency, version, requires )
			)
		);
		checked.push( ...checks );
	}
	return checked;
}

async function checkVersion(
	store: ArtifactStore,
	dependency: string,
	version: string,
	requires: RequiredExports[]
): Promise< ReleaseCheck > {
	try {
		let artifact;
		for ( const { request, names, privateMembers } of requires ) {
			artifact ??= await store.package( dependency, version );
			const exported = readPackageExports(
				artifact.directory,
				artifact.manifest,
				request
			);
			if ( ! exported ) {
				return {
					version,
					status: 'fail',
					reason: `Missing JavaScript entrypoint ${ request }.`,
				};
			}
			const missing = names.filter( ( name ) => ! exported.has( name ) );
			if ( missing.length ) {
				return {
					version,
					status: 'fail',
					reason: `${ request } is missing ${ missing.join( ', ' ) }.`,
				};
			}
			if ( privateMembers ) {
				const locked = readPackagePrivateMembers(
					artifact.directory,
					artifact.manifest,
					request
				);
				const missingMembers = privateMembers.filter(
					( name ) => ! locked.has( name )
				);
				if ( missingMembers.length ) {
					return {
						version,
						status: 'fail',
						reason: `${ request } does not lock ${ missingMembers.join( ', ' ) } in privateApis.`,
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
