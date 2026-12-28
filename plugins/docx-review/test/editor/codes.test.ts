/**
 * Every message of the converter has a heading someone chose for it. When this
 * fails, a code is new: read its message and put it in the right list.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { groupLosses } from '../../src/editor/export-groups.ts';
import { groupImport } from '../../src/editor/import-groups.ts';
import type { Loss } from '../../src/core/types.ts';

const root = fileURLToPath( new URL( '../../', import.meta.url ) );
const sourcesIn = ( folder: string ) =>
	readdirSync( root + folder )
		.filter( ( name ) => /\.(?:ts|php)$/.test( name ) )
		// Its codes are for tests, not for people.
		.filter( ( name ) => name !== 'write-validate.ts' )
		.map( ( name ) => ( {
			name,
			source: readFileSync( `${ root }${ folder }/${ name }`, 'utf8' ),
		} ) );
const core = sourcesIn( 'src/core' );
const isImport = ( { name }: { name: string } ) =>
	/^(?:read|to-wordpress|external)/.test( name );
const isExport = ( file: { name: string } ) =>
	! isImport( file ) || file.name === 'external.ts';

const PATTERNS = [
	// A code and its sentence, in a call or a list.
	/(?<!DocxError\(\s*)'([a-z][a-z\d-]*)',\s*['"`](?:[A-Z]|\$\{)/g,
	// In the list of sentences of the reader.
	/^\t'?([a-z][a-z\d-]*)'?:\s*['"`][A-Z]/gm,
	/\blosses\.add\(\s*'([^']+)'/g,
	/\bcode(?::| ===) '([^']+)'/g,
	// In PHP.
	/->lose\(\s*'([^']+)'/g,
];
const codesIn = ( files: Array< { source: string } > ) => [
	...new Set(
		files.flatMap( ( { source } ) =>
			PATTERNS.flatMap( ( pattern ) =>
				[ ...source.matchAll( pattern ) ].map( ( [ , code ] ) => code )
			)
		)
	),
];

/**
 * What the severity of the message decides: lost, or not shown but kept.
 * The others have a heading of their own.
 */
const BY_SEVERITY = new Set(
	`
	added-and-removed alternate-content appearance bookmark capitals
	cell-structure chart checkbox comment-anchor comment-content
	comment-missing comment-threads comment-unanchored content-control
	content-control-change content-markup content-text custom-heading
	custom-xml-markup damaged-bytes damaged-part diagram drawing
	editing-permission embedded-object endnotes equation field
	field-code-text field-without-result footnote-missing footnote-unused
	format-change format-change-not-shown frame glossary heading-numbering
	hidden-change hidden-paragraph-mark hidden-text hidden-tracked-change
	horizontal-line image image-format image-limit image-missing
	image-position imported-file imported-file-missing index-entry ink
	internal-link justify link list-level list-numbering macros
	merged-cell-text missing-part mixed-list nested-table not-checked
	note-date numbering-change original-not-kept page-break
	page-break-before page-footer page-header page-layout
	paragraph-format-change ruby section-break section-format-change
	signature subdocument suggestion-refused suggestion-unanchored symbol
	symbol-missing table-format-authors table-format-change table-layout
	text-box text-box-content text-direction text-effects tracked-comment
	unknown-element
`
		.trim()
		.split( /\s+/ )
);

const loss = ( code: string, severity: Loss[ 'severity' ] ): Loss => ( {
	severity,
	code,
	message: `About ${ code }.`,
	count: 1,
} );

test( 'the codes are found', () => {
	const imported = codesIn( core.filter( isImport ) );
	const exported = codesIn( core.filter( isExport ) );
	for ( const code of [
		'chart',
		'field',
		'hidden-change',
		'image-format',
	] ) {
		assert.ok( imported.includes( code ), code );
	}
	for ( const code of [
		'blank-paragraph',
		'cell-edit',
		'external-content',
		'image',
		'macros',
		'nested-change',
		'table-edited',
		'undecided-change',
	] ) {
		assert.ok( exported.includes( code ), code );
	}
	// A code in a variable could be missed. The codes of these are found where
	// they are set, or in the list of the reader.
	const variables = core.flatMap( ( { name, source } ) =>
		[
			...source.matchAll(
				/(?:\b(?:lose|miss|this\.report|losses\.add)\()\s*([^'\s)][^,)\n]*)/g
			),
		].map( ( [ , argument ] ) => `${ name } ${ argument.trim() }` )
	);
	assert.deepEqual( [ ...new Set( variables ) ].sort(), [
		'from-wordpress.ts `block:${ name }${ code }`',
		'from-wordpress.ts code',
		'from-wordpress.ts code: string',
		'read.ts code',
		"read.ts kind === 'header' ? 'page-header' : 'page-footer'",
		"read.ts symbol ? 'symbol' : 'symbol-missing'",
		'to-wordpress.ts ...( UNUSED_CHANGES[ kind ] ?? [',
		'to-wordpress.ts code',
		'to-wordpress.ts code: string',
	] );
} );

test( 'every message of an export has a heading', () => {
	const unknown = codesIn( core.filter( isExport ) ).filter(
		( code ) => groupLosses( [ loss( code, 'lost' ) ] ).other.length
	);
	assert.deepEqual( unknown, [], 'Add these to export-groups.ts.' );
} );

test( 'every message of an import has a heading', () => {
	const codes = codesIn( [
		...core.filter( isImport ),
		...sourcesIn( 'includes' ),
	] );
	const unknown = codes.filter( ( code ) => {
		const { unsafe, review } = groupImport(
			[ loss( code, 'preserved' ) ],
			true
		);
		return ! unsafe.length && ! review.length && ! BY_SEVERITY.has( code );
	} );
	assert.deepEqual(
		unknown,
		[],
		'Add these to import-groups.ts, or to the list in this test.'
	);
} );
