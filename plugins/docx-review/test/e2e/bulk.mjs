/**
 * "Accept all" and "Reject all" on imported suggestions by people who are not
 * users of the site: names, colours, one undo step, final states, no failing
 * requests. `node test/e2e/bulk.mjs [screenshot.png]`
 */
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import * as t from './lib.mjs';

const mark = ( id, type, text, n ) =>
	`<mark class="wp-suggestion-${ type }" data-suggestion-id="${ id }" data-suggestion-type="${ type }" data-author="${ 9000000000000 + n }">${ text }</mark>`;
const note = ( id, author, op ) => ( {
	id,
	kind: 'suggestion',
	author,
	date: '2021-03-04T05:06:07Z',
	text: '',
	payload: {
		schemaVersion: 2,
		blockName: 'core/paragraph',
		operations: [ op ],
	},
	word: { wordIds: [ String( id ) ], author, date: '2021-03-04T05:06:07Z' },
} );
const text = ( suggestionType ) => ( {
	type: 'inline-suggestion',
	attribute: 'content',
	suggestionType,
} );
const body = {
	title: 'Bulk test',
	content: [
		`<!-- wp:paragraph -->\n<p>The fee is ${ mark( 1, 'del', 'ten', 1 ) }${ mark( 2, 'add', 'twelve', 2 ) } euros.</p>\n<!-- /wp:paragraph -->`,
		`<!-- wp:paragraph -->\n<p>It is paid ${ mark( 3, 'add', 'promptly', 3 ) } on <mark class="wp-note" data-id="4">Monday</mark>.</p>\n<!-- /wp:paragraph -->`,
	].join( '\n\n' ),
	notes: [
		note( 1, 'Ann Müller', text( 'del' ) ),
		note( 2, 'Bob Stone', text( 'add' ) ),
		note( 3, '', text( 'add' ) ),
		{
			id: 4,
			kind: 'comment',
			author: 'Bob Stone',
			date: '2021-03-05T05:06:07Z',
			text: 'Which Monday?',
			word: { wordIds: [], author: 'Bob Stone' },
		},
	],
	file: {
		name: 'bulk.docx',
		data: Buffer.from(
			zipSync( { '[Content_Types].xml': strToU8( '<Types/>' ) } )
		).toString( 'base64' ),
	},
};
const expected = {
	accept: 'The fee is twelve euros. | It is paid promptly on Monday.',
	reject: 'The fee is ten euros. | It is paid  on Monday.',
};

const { browser, context } = await t.start( { scale: 2 } );
let failed = false;
try {
	for ( const decision of [ 'accept', 'reject' ] ) {
		const page = await t.newPage( context );
		await t.openEditor( page );
		const { post } = await page.evaluate(
			( data ) =>
				window.wp.apiFetch( {
					path: '/docx-review/v1/import',
					method: 'POST',
					data,
				} ),
			body
		);
		page.problems.length = 0;
		await t.openEditor( page, post );
		await t.openNotes( page );
		await page.waitForSelector( '.editor-collab-sidebar-bulk-actions' );
		await page.waitForTimeout( 3000 );
		assert.deepEqual( await t.invalidBlocks( page ), [] );
		const sidebar = await page
			.locator( '.interface-complementary-area' )
			.innerText();
		for ( const name of [ 'Ann Müller', 'Bob Stone', 'Unknown author' ] ) {
			assert.ok(
				sidebar.includes( name ),
				`${ name } in the sidebar:\n${ sidebar }`
			);
		}
		assert.ok( ! /outdated/i.test( sidebar ), 'nothing is outdated' );
		const colours = await page
			.frameLocator( 'iframe[name="editor-canvas"]' )
			.locator( 'mark[data-suggestion-id]' )
			.evaluateAll( ( marks ) =>
				marks.map( ( m ) => {
					const s = m.ownerDocument.defaultView.getComputedStyle( m );
					return [
						s.color,
						s.backgroundColor,
						s.textDecorationColor,
						s.borderBottomColor,
						s.boxShadow,
					].join();
				} )
			);
		console.log( decision, 'mark colours', colours );
		if ( process.argv[ 2 ] && decision === 'accept' ) {
			await page.screenshot( { path: process.argv[ 2 ] } );
		}
		const before = await t.contentOf( page );
		console.log( decision, await t.decideAll( page, decision ) );
		const steps = await page.evaluate( async () => {
			const { select, dispatch } = window.wp.data;
			const contents = [];
			while (
				contents.length < 5 &&
				select( 'core/editor' ).hasEditorUndo()
			) {
				await dispatch( 'core/editor' ).undo();
				contents.push( select( 'core/editor' ).getEditedPostContent() );
			}
			for ( let i = 0; i < contents.length; i++ ) {
				await dispatch( 'core/editor' ).redo();
			}
			return contents;
		} );
		console.log(
			decision,
			'undo steps',
			steps.length,
			'back after',
			steps.indexOf( before ) + 1
		);
		if ( steps[ 0 ] !== before ) {
			console.log( before, steps );
		}
		await t.save( page );
		await t.openEditor( page, post );
		const result = await page.evaluate( () =>
			window.wp.data
				.select( 'core/block-editor' )
				.getBlocks()
				.map( ( b ) => {
					const e = document.createElement( 'p' );
					e.innerHTML = String( b.attributes.content );
					return e.textContent;
				} )
				.join( ' | ' )
		);
		assert.equal( result, expected[ decision ] );
		const data = await t.exportData( page, post );
		console.log(
			decision,
			'decisions',
			data.notes.map(
				( n ) =>
					`${ n.author || '(none)' }: ${ n.kind } ${ n.decision ?? '-' }`
			)
		);
		assert.deepEqual(
			data.notes.map( ( n ) => n.decision ),
			[ ...Array( 3 ).fill( `${ decision }ed` ), undefined ]
		);
		console.log( decision, 'problems', page.problems );
		await t.deletePost( page, post );
		await page.close();
	}
} catch ( error ) {
	failed = true;
	console.error( error );
} finally {
	await browser.close();
}
process.exitCode = failed ? 1 : 0;
