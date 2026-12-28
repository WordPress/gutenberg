/**
 * Suggestions of several authors in one table, each decided on its own from
 * its card: text in cells, a row added, a row deleted, an empty row added and
 * a column added. Also undo, save, reload and what readers see.
 * `node test/e2e/tables.mjs [screenshot.png]`
 */
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import * as t from './lib.mjs';

const ZWSP = '\u200B';
const mark = ( id, type, text, scope ) =>
	`<mark data-suggestion-id="${ id }" data-suggestion-type="${ type }" data-author="${
		9000000000000 + id
	}"${
		scope ? ` data-suggestion-scope="${ scope }"` : ''
	} class="wp-suggestion-${ type }">${ text }</mark>`;
const row = ( id, type, text ) => mark( id, type, text, 'row' );
const lines = [
	[
		`Fee ${ mark( 1, 'add', 'due' ) }`,
		mark( 2, 'del', '10%' ),
		mark( 6, 'add', 'EUR', 'cell' ),
	],
	[ row( 3, 'add', 'Tax' ), row( 3, 'add', '19%' ), '' ],
	[ row( 4, 'del', 'Tip' ), row( 4, 'del', '5%' ), '' ],
	[ row( 5, 'add', ZWSP ), '', '' ],
	[ 'Total', '100%', mark( 6, 'add', ZWSP, 'cell' ) ],
];
const table = ( cells ) =>
	`<!-- wp:table {"metadata":{"noteId":[1,2,3,4,5,6]}} -->\n<figure class="wp-block-table"><table class="has-fixed-layout"><tbody>${ cells
		.map(
			( line ) =>
				`<tr>${ line.map( ( c ) => `<td>${ c }</td>` ).join( '' ) }</tr>`
		)
		.join( '' ) }</tbody></table></figure>\n<!-- /wp:table -->`;
const names = [ 'Ann', 'Bob', 'Cleo', 'Dan', 'Eve', 'Finn' ];
const note = ( id, suggestionType, attribute, scope ) => ( {
	id,
	kind: 'suggestion',
	author: names[ id - 1 ],
	date: `2021-03-0${ id }T05:06:07Z`,
	text: '',
	payload: {
		schemaVersion: 2,
		blockName: 'core/table',
		operations: [
			{
				type: 'inline-suggestion',
				attribute,
				suggestionType,
				...( scope && { scope } ),
			},
		],
	},
	word: {
		wordIds: [ String( id ) ],
		author: names[ id - 1 ],
		date: `2021-03-0${ id }T05:06:07Z`,
	},
} );
const body = {
	title: 'Table test',
	content: table( lines ),
	notes: [
		note( 1, 'add', 'body.0.cells.0.content' ),
		note( 2, 'del', 'body.0.cells.1.content' ),
		note( 3, 'add', 'body.1.cells.0.content', 'row' ),
		note( 4, 'del', 'body.2.cells.0.content', 'row' ),
		note( 5, 'add', 'body.3.cells.0.content', 'row' ),
		note( 6, 'add', 'body.0.cells.2.content', 'cell' ),
	],
	file: {
		name: 'tables.docx',
		data: Buffer.from(
			zipSync( { '[Content_Types].xml': strToU8( '<Types/>' ) } )
		).toString( 'base64' ),
	},
};
// Decided one after the other, with the table after each.
const steps = [
	[
		'Cleo',
		'Accept',
		[ 'Fee due|10%|EUR', 'Tax|19%|', 'Tip|5%|', '||', 'Total|100%|' ],
	],
	[ 'Dan', 'Accept', [ 'Fee due|10%|EUR', 'Tax|19%|', '||', 'Total|100%|' ] ],
	[ 'Eve', 'Reject', [ 'Fee due|10%|EUR', 'Tax|19%|', 'Total|100%|' ] ],
	[ 'Ann', 'Reject', [ 'Fee |10%|EUR', 'Tax|19%|', 'Total|100%|' ] ],
	[ 'Bob', 'Accept', [ 'Fee ||EUR', 'Tax|19%|', 'Total|100%|' ] ],
];

const cellsOf = ( page ) =>
	page.evaluate( () =>
		window.wp.data
			.select( 'core/block-editor' )
			.getBlocks()[ 0 ]
			?.attributes.body.map( ( { cells } ) =>
				cells
					.map( ( { content } ) =>
						( content.text ?? String( content ) ).replace(
							/\u200B/g,
							''
						)
					)
					.join( '|' )
			)
	);
const publicRows = async ( page, post ) => {
	const html = await page.evaluate(
		( id ) =>
			window.wp
				.apiFetch( { path: `/wp/v2/posts/${ id }?context=view` } )
				.then( ( data ) => data.content.rendered ),
		post
	);
	assert.ok( ! /suggestion|\u200B/.test( html ), html );
	return [ ...html.matchAll( /<tr>(.*?)<\/tr>/g ) ].map( ( [ , cells ] ) =>
		[ ...cells.matchAll( /<td>(.*?)<\/td>/g ) ]
			.map( ( [ , cell ] ) => cell.trim() )
			.join( '|' )
	);
};

const { browser, context } = await t.start( { scale: 2 } );
let failed = false;
const page = await t.newPage( context );
let post;
try {
	await t.openEditor( page );
	( { post } = await page.evaluate(
		( data ) =>
			window.wp.apiFetch( {
				path: '/docx-review/v1/import',
				method: 'POST',
				data,
			} ),
		body
	) );
	assert.deepEqual( await publicRows( page, post ), [
		'Fee|10%',
		'Tip|5%|',
		'Total|100%',
	] );
	page.problems.length = 0;
	await t.openEditor( page, post );
	await t.openNotes( page );
	const cards = page.locator( '.editor-collab-sidebar-panel__thread' );
	await cards.nth( 5 ).waitFor();
	await page.waitForTimeout( 2000 );
	assert.deepEqual( await t.invalidBlocks( page ), [] );
	console.log( 'cards', await cards.allInnerTexts() );
	assert.deepEqual(
		( await cards.allInnerTexts() ).map(
			( card ) => names.filter( ( name ) => card.includes( name ) )[ 0 ]
		),
		names
	);

	const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
	console.log(
		'rows tinted',
		await canvas
			.locator( 'tbody tr' )
			.evaluateAll( ( rows ) =>
				rows.map(
					( r ) => window.getComputedStyle( r ).backgroundColor
				)
			)
	);
	// Selecting a card highlights its cells.
	await cards.filter( { hasText: 'Cleo' } ).click();
	await page.waitForTimeout( 500 );
	console.log(
		'decorated runs',
		await canvas
			.locator( 'mark.annotation-text-core-suggestion' )
			.allInnerTexts()
	);
	if ( process.argv[ 2 ] ) {
		await page.screenshot( { path: process.argv[ 2 ] } );
	}

	for ( const [ name, decision, expected ] of steps ) {
		const before = await cellsOf( page );
		const card = cards.filter( { hasText: name } );
		await card.click();
		const button = card.getByRole( 'button', {
			name: `${ decision } suggestion`,
		} );
		await button.click();
		await page.waitForTimeout( 700 );
		assert.deepEqual( await cellsOf( page ), expected, name );
		// One undo step, and back.
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/editor' ).undo()
		);
		await page.waitForTimeout( 300 );
		assert.deepEqual( await cellsOf( page ), before, `undo ${ name }` );
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/editor' ).redo()
		);
		await page.waitForTimeout( 300 );
		assert.deepEqual( await cellsOf( page ), expected, `redo ${ name }` );
		console.log( name, decision, 'ok' );
	}
	await t.save( page );
	assert.deepEqual( await publicRows( page, post ), [
		'Fee|',
		'Tax|19%|',
		'Total|100%',
	] );
	await t.openEditor( page, post );
	await t.openNotes( page );
	assert.deepEqual( await t.invalidBlocks( page ), [] );
	// Rich text drops a space at the end of a field when it loads.
	assert.deepEqual( await cellsOf( page ), [
		'Fee||EUR',
		...steps.at( -1 )[ 2 ].slice( 1 ),
	] );
	await page.waitForTimeout( 2000 );
	const last = cards.filter( { hasText: 'Finn' } );
	await last.click();
	await last.getByRole( 'button', { name: 'Accept suggestion' } ).click();
	await page.waitForTimeout( 700 );
	await t.save( page );
	const content = await t.contentOf( page );
	assert.ok( ! /suggestion-id|\u200B/.test( content ), content );
	assert.deepEqual( await publicRows( page, post ), [
		'Fee||EUR',
		'Tax|19%|',
		'Total|100%|',
	] );
	console.log(
		'decisions',
		( await t.exportData( page, post ) ).notes.map(
			( n ) => `${ n.author } ${ n.decision }`
		)
	);
	console.log( 'problems', page.problems );
} catch ( error ) {
	failed = true;
	console.error( error, page.problems );
	await page.screenshot( { path: process.argv[ 2 ] || 'tables-failed.png' } );
} finally {
	if ( post ) {
		await t.deletePost( page, post );
	}
	await browser.close();
}
process.exitCode = failed ? 1 : 0;
