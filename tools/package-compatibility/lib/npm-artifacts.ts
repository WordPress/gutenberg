import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pacote from 'pacote';
import type { Packument as RegistryPackument } from 'pacote';

type RegistryVersion = {
	dist?: { tarball?: string; integrity?: string; shasum?: string };
};
type Packument = { versions: Record< string, RegistryVersion > };
export type Manifest = {
	name: string;
	version: string;
	exports?: unknown;
	dependencies?: Record< string, string >;
	optionalDependencies?: Record< string, string >;
	peerDependencies?: Record< string, string >;
};

const npmRegistry = 'https://registry.npmjs.org';

export function createArtifactStore( cache: string, scratch: string ) {
	const options = {
		cache,
		registry: npmRegistry,
		preferOffline: true,
		timeout: 60_000,
		packumentCache: new Map< string, RegistryPackument >(),
		allowGit: 'none',
		allowRemote: 'none',
		allowFile: 'none',
		allowDirectory: 'none',
	};

	async function registry( name: string ): Promise< Packument > {
		const data = await pacote.packument( name, options );
		if (
			! data?.versions ||
			typeof data.versions !== 'object' ||
			Array.isArray( data.versions )
		) {
			throw new Error( `Expected npm registry metadata for ${ name }.` );
		}
		return data;
	}

	async function extractPackage( name: string, version: string ) {
		const metadata = ( await registry( name ) ).versions[ version ]?.dist;
		if (
			! metadata?.tarball ||
			new URL( metadata.tarball ).origin !== npmRegistry
		) {
			throw new Error(
				`No npm registry archive for ${ name }@${ version }.`
			);
		}
		if ( ! metadata.integrity && ! metadata.shasum ) {
			throw new Error(
				`Missing npm registry integrity metadata for ${ name }@${ version }.`
			);
		}
		const directory = mkdtempSync( join( scratch, 'package-' ) );
		await pacote.extract( `${ name }@${ version }`, directory, options );
		const manifest: Manifest = JSON.parse(
			readFileSync( join( directory, 'package.json' ), 'utf8' )
		);
		if ( manifest?.name !== name || manifest.version !== version ) {
			throw new Error(
				`The archive manifest does not match ${ name }@${ version }.`
			);
		}
		return { directory, manifest };
	}

	return {
		registry,
		package: extractPackage,
	};
}

export type ArtifactStore = ReturnType< typeof createArtifactStore >;
