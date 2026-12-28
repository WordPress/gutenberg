import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupLosses } from '../../src/editor/export-groups.ts';
import type { Loss } from '../../src/core/types.ts';

const loss = (
	code: string,
	severity: Loss[ 'severity' ] = 'lost'
): Loss => ( {
	severity,
	code,
	message: `About ${ code }.`,
	count: 1,
} );

test( 'what is in the file, but different, is not called missing', () => {
	const losses = [
		'blank-paragraph',
		'field-text',
		'change-rewritten',
		'export-differs',
		'image-linked',
		'list-number',
		'macros',
		'move-split',
		'comment-anchor',
		'block:core/verse',
		'block:core/group:container',
	].map( ( code ) => loss( code ) );
	losses.push( loss( 'undecided-change', 'preserved' ) );
	assert.deepEqual( groupLosses( losses ), {
		missing: [],
		differs: losses,
		other: [],
	} );
} );

test( 'what is not in the file is called missing', () => {
	const losses = [
		'image',
		'block:core/video:left-out',
		'list-start',
		'link-address',
		'hidden-content',
		'embedded-file',
		'text-format',
		'table-edited',
		'link-target',
		'label-edit',
		'block-settings',
	].map( ( code ) => loss( code ) );
	assert.deepEqual( groupLosses( losses ).missing, losses );
} );

test( 'what Word loads from elsewhere comes first', () => {
	const external = loss( 'external-content', 'preserved' );
	const others = [ loss( 'macros', 'preserved' ), loss( 'move-split' ) ];
	assert.deepEqual( groupLosses( [ ...others, external ] ).differs, [
		external,
		...others,
	] );
} );

test( 'a message of an unknown kind is never hidden', () => {
	const losses = [
		loss( 'made-up-tomorrow' ),
		loss( 'image' ),
		loss( '' ),
		{ message: 'Without a code.' } as Loss,
		loss( 'made-up-too', 'unheard-of' as Loss[ 'severity' ] ),
		loss( 'new-and-kept', 'preserved' ),
		loss( 'constructor' ),
	];
	const { missing, differs, other } = groupLosses( losses );
	assert.deepEqual(
		other.map( ( { message } ) => message ),
		[
			'About made-up-tomorrow.',
			'About .',
			'Without a code.',
			'About made-up-too.',
			'About constructor.',
		]
	);
	assert.equal( missing.length + differs.length + other.length, 7 );
} );
