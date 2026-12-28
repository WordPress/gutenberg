import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	attr,
	child,
	createElement,
	decodeXml,
	encodeXml,
	parseXml,
	serializeXml,
} from '../../src/core/xml.ts';
import { DocxError, openPackage, writePackage } from '../../src/core/zip.ts';
import { buildDocx } from './build.ts';

test( 'writes back exactly what it read', () => {
	for ( const source of [
		'\ufeff<?xml version="1.0"?>\r\n<!-- a > b --><a  x = "1"\ty=\'<&quot;\' ><b /><![CDATA[ <x> ]]>&#x41;&amp;</a >\n',
		'<!DOCTYPE a [ <!ENTITY e "]>"> ]><a>&e;<?pi x?></a>',
	] ) {
		assert.equal( serializeXml( parseXml( source ) ), source );
	}
} );

test( 'resolves names by namespace, not by prefix', () => {
	const { root } = parseXml(
		'<q:p xmlns:q="http://purl.oclc.org/ooxml/wordprocessingml/main" q:val="1"><x xmlns="urn:x"/></q:p>'
	);
	assert.equal( root.tag, 'w:p' );
	assert.equal( attr( root, 'w:val' ), '1' );
	assert.ok( child( root, '{urn:x}x' ) );
} );

test( 'never expands entities a file defines', () => {
	const { root } = parseXml(
		'<!DOCTYPE a [<!ENTITY b "xxxxxxxx"><!ENTITY c "&b;&b;&b;">]><a>&c;</a>'
	);
	const [ text ] = root.children;
	assert.equal( text.type === 'text' && text.value, '&c;' );
} );

test( 'refuses broken and very deep input with an error', () => {
	for ( const source of [
		'',
		'<a>',
		'<a></b>',
		'<a b></a>',
		'<a b="</a>',
		'<a/><b/>',
		'text',
		'<a>'.repeat( 5000 ),
	] ) {
		assert.throws( () => parseXml( source ), { name: 'XmlError' } );
	}
} );

test( 'rebuilds only what was edited', () => {
	const { root } = parseXml( "<a  x='1'><b  y='2'/><c/></a>" );
	root.attributes[ 0 ].value = '"';
	root.dirty = true;
	root.children.push( createElement( 'd', {}, [ '<' ] ) );
	assert.equal(
		serializeXml( root ),
		`<a x="&quot;"><b  y='2'/><c/><d>&lt;</d></a>`
	);
} );

test( 'keeps UTF-16 parts in UTF-16', () => {
	const bytes = new Uint8Array( [
		0xff, 0xfe, 0x3c, 0, 0xe4, 0, 0x2f, 0, 0x3e, 0,
	] );
	const { text, encoding } = decodeXml( bytes );
	assert.equal( text, '\ufeff<ä/>' );
	assert.deepEqual( encodeXml( text, encoding ), bytes );
} );

test( 'a package keeps its order and bytes', () => {
	const pkg = openPackage( buildDocx( { body: '' } ) );
	const names = pkg.names();
	pkg.set( 'WORD/document.xml', new Uint8Array( [ 1 ] ) );
	const again = openPackage( writePackage( pkg ) );
	assert.deepEqual( again.names(), names );
	assert.deepEqual( again.get( '_rels/.rels' ), pkg.get( '_rels/.rels' ) );
	assert.deepEqual(
		again.get( 'word/document.xml' ),
		new Uint8Array( [ 1 ] )
	);
} );

test( 'explains files it cannot open', () => {
	const code = ( bytes: Uint8Array, limits = {} ) => {
		try {
			openPackage( bytes, limits );
		} catch ( error ) {
			return error instanceof DocxError && error.code;
		}
	};
	assert.equal( code( new Uint8Array( 10 ) ), 'not-a-docx' );
	assert.equal(
		code( new Uint8Array( [ 0xd0, 0xcf, 0x11, 0xe0 ] ) ),
		'old-doc-or-encrypted'
	);
	assert.equal(
		code( buildDocx( { body: '' } ), { maxBytes: 100 } ),
		'too-large'
	);
} );
