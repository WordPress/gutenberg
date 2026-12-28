/**
 * Skipped list levels in the post editor and both site editors: no empty line
 * for the item that fills the level, while a person can still reach it.
 * `node test/e2e/spacer.mjs file.docx [--v2]`. With `--v2` the site must have
 * the experiment `gutenberg-extensible-site-editor` on.
 */
import { readFileSync } from 'node:fs';
import { readDocx } from '../../src/core/read.ts';
import { toWordPress } from '../../src/core/to-wordpress.ts';
import * as t from './lib.mjs';

const [ file, v2 ] = process.argv.slice( 2 );
const bytes = readFileSync( file );
const imported = toWordPress( readDocx( new Uint8Array( bytes ) ) );
// An empty item in the same kind of list, but made by a person.
const own = `<!-- wp:list {"ordered":true,"type":"none"} -->
<ol style="list-style-type:none" class="wp-block-list"><!-- wp:list-item -->
<li></li>
<!-- /wp:list-item --></ol>
<!-- /wp:list -->`;
const { browser, context } = await t.start();
let failed = 0;
const check = ( name, isGood ) => {
	console.log( `${ isGood ? 'ok  ' : 'FAIL' } ${ name }` );
	failed += isGood ? 0 : 1;
};
const page = await t.newPage( context );
let post;
try {
	await t.openEditor( page );
	const made = await page.evaluate(
		( data ) =>
			window.wp.apiFetch( {
				path: '/docx-review/v1/import',
				method: 'POST',
				data,
			} ),
		{
			postType: 'page',
			title: 'Spacer test',
			content: `${ imported.content }\n\n${ own }`,
			notes: imported.notes,
			footnotes: imported.footnotes,
			media: [],
			losses: [],
			stats: imported.stats,
			file: { name: 'spacer.docx', data: bytes.toString( 'base64' ) },
		}
	);
	post = made.post;
	const places = {
		'post editor': `post.php?post=${ post }&action=edit`,
		'site editor': `site-editor.php?p=%2Fpage%2F${ post }&canvas=edit`,
		...( v2 && {
			'extensible site editor': `admin.php?page=site-editor-v2&p=%2Ftypes%2Fpage%2Fedit%2F${ post }`,
		} ),
	};
	for ( const [ place, url ] of Object.entries( places ) ) {
		await page.goto( `${ t.BASE }/wp-admin/${ url }` );
		await page.waitForFunction(
			() =>
				window.wp?.data?.select( 'core/editor' )?.getCurrentPostId?.(),
			null,
			{ timeout: 60000 }
		);
		await page
			.getByRole( 'button', { name: 'Get started' } )
			.click( { timeout: 4000 } )
			.catch( () => {} );
		const frame = page.frameLocator( 'iframe[name="editor-canvas"]' );
		const spacer = frame.locator( '.docx-review-spacer' ).first();
		await spacer.waitFor( { timeout: 60000 } );
		const text = spacer.locator( '> .block-editor-rich-text__editable' );
		const count = await frame.locator( '.docx-review-spacer' ).count();
		check( `${ place }: ${ count } spacers`, count > 0 );
		check(
			`${ place }: none shows an empty line`,
			await frame
				.locator(
					'.docx-review-spacer > .block-editor-rich-text__editable'
				)
				.evaluateAll( ( all ) =>
					all.every( ( one ) => one.offsetHeight === 0 )
				)
		);
		check(
			`${ place }: an empty item of a person shows`,
			await frame
				.locator( '.wp-block-list-item:not(.docx-review-spacer)' )
				.last()
				.locator( '> .block-editor-rich-text__editable' )
				.isVisible()
		);
		const id = ( await spacer.getAttribute( 'id' ) ).slice( 6 );
		// What a press in List View does.
		await page.evaluate(
			( block ) =>
				window.wp.data
					.dispatch( 'core/block-editor' )
					.selectBlock( block ),
			id
		);
		await text.waitFor( { state: 'visible', timeout: 10000 } );
		await page.waitForTimeout( 500 );
		await page.keyboard.type( 'Typed' );
		check(
			`${ place }: once selected, it shows and takes text`,
			( await text.innerText() ).includes( 'Typed' )
		);
		await page.evaluate( () =>
			window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
		);
		check( `${ place }: the text stays visible`, await text.isVisible() );
	}
	const front = await page.request.get(
		`${ t.BASE }/?page_id=${ post }&preview=true`
	);
	check(
		'nothing is loaded on the front end',
		! ( await front.text() ).includes( 'docx-review/build' )
	);
} catch ( error ) {
	check( error.message, false );
} finally {
	if ( post ) {
		await t.openEditor( page );
		await page.evaluate(
			( id ) =>
				window.wp.apiFetch( {
					path: `/wp/v2/pages/${ id }?force=true`,
					method: 'DELETE',
				} ),
			post
		);
	}
	await browser.close();
	process.exitCode = failed ? 1 : 0;
}
