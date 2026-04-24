#!/usr/bin/env node
import { readFileSync } from 'node:fs';

const manifestPath = process.argv[ 2 ];
if ( ! manifestPath ) {
	console.error( 'usage: list-manifest.mjs <path-to-components.json>' );
	process.exit( 1 );
}

const raw = readFileSync( manifestPath, 'utf8' );
const m = JSON.parse( raw );

const byPkg = {};
for ( const [ , v ] of Object.entries( m.components ) ) {
	const match = v.path.match( /\.\.\/packages\/([^/]+)\// );
	if ( ! match ) continue;
	const pkg = '@wordpress/' + match[ 1 ];
	const names = new Set();
	const importMatch = /\{([^}]+)\}/.exec( v.import );
	if ( importMatch ) {
		for ( const n of importMatch[ 1 ].split( ',' ) ) {
			const t = n.trim();
			if ( t ) names.add( t );
		}
	}
	names.add( v.name );
	for ( const name of names ) {
		byPkg[ pkg ] = byPkg[ pkg ] ?? new Set();
		byPkg[ pkg ].add( name );
	}
}
for ( const p of Object.keys( byPkg ).sort() ) {
	console.log( p + ':' );
	for ( const n of [ ...byPkg[ p ] ].sort() ) console.log( '  ' + n );
}
