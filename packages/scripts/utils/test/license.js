import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
const { detectTypeFromLicenseText, checkAllCompatible } = createRequire(
	import.meta.url
)( '../license' );

const currentDirectory = path.dirname( fileURLToPath( import.meta.url ) );

describe( 'detectTypeFromLicenseText', () => {
	let licenseText;

	it( "should return 'Apache 2.0' when the license text is the Apache 2.0 license", () => {
		licenseText = fs
			.readFileSync(
				path.resolve( currentDirectory, 'licenses/apache2.txt' )
			)
			.toString();

		expect( detectTypeFromLicenseText( licenseText ) ).toBe( 'Apache-2.0' );
	} );

	it( "should return 'BSD' when the license text is the BSD 3-clause license", () => {
		licenseText = fs
			.readFileSync(
				path.resolve( currentDirectory, 'licenses/bsd3clause.txt' )
			)
			.toString();

		expect( detectTypeFromLicenseText( licenseText ) ).toBe( 'BSD' );
	} );

	it( "should return 'BSD-3-Clause-W3C' when the license text is the W3C variation of the BSD 3-clause license", () => {
		licenseText = fs
			.readFileSync(
				path.resolve( currentDirectory, 'licenses/w3cbsd.txt' )
			)
			.toString();

		expect( detectTypeFromLicenseText( licenseText ) ).toBe(
			'BSD-3-Clause-W3C'
		);
	} );

	it( "should return 'MIT' when the license text is the MIT license", () => {
		licenseText = fs
			.readFileSync(
				path.resolve( currentDirectory, 'licenses/mit.txt' )
			)
			.toString();

		expect( detectTypeFromLicenseText( licenseText ) ).toBe( 'MIT' );
	} );

	it( "should return 'Apache2 AND MIT' when the license text is Apache2 followed by MIT license", () => {
		licenseText = fs
			.readFileSync(
				path.resolve( currentDirectory, 'licenses/apache2-mit.txt' )
			)
			.toString();

		expect( detectTypeFromLicenseText( licenseText ) ).toBe(
			'Apache-2.0 AND MIT'
		);
	} );
} );

describe( 'checkAllCompatible', () => {
	it( 'accepts an OR expression when one license is allowed', () => {
		expect( checkAllCompatible( [ '(MIT OR Zlib)' ], [ 'MIT' ] ) ).toBe(
			true
		);
	} );

	it( 'rejects an OR expression when no license is allowed', () => {
		expect( checkAllCompatible( [ '(MIT OR Zlib)' ], [ 'ISC' ] ) ).toBe(
			false
		);
	} );

	it( "should return 'true' when single license is in the allowed list", () => {
		expect( checkAllCompatible( [ 'B' ], [ 'A', 'B', 'C' ] ) ).toBe( true );
	} );

	it( "should return 'false' when single license is not in the allowed list", () => {
		expect( checkAllCompatible( [ 'D' ], [ 'A', 'B', 'C' ] ) ).toBe(
			false
		);
	} );

	it( "should return 'true' when all licenses are in the allowed list", () => {
		expect( checkAllCompatible( [ 'A', 'C' ], [ 'A', 'B', 'C' ] ) ).toBe(
			true
		);
	} );

	it( "should return 'false' when any license is not in the allowed list", () => {
		expect( checkAllCompatible( [ 'A', 'D' ], [ 'A', 'B', 'C' ] ) ).toBe(
			false
		);
	} );
} );
