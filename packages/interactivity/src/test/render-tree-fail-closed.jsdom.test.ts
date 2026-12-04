import { Fragment, h } from 'preact';
import { expect, it } from 'vitest';
import { rebuildPathNode } from '../render-tree';

const Unsupported = () => null;

it( 'returns null for an unsupported wrapper', () => {
	const wrapper = h( Unsupported as any, null ) as any;
	const child = h( 'span', null ) as any;
	expect( rebuildPathNode( wrapper, child, child, child ) ).toBeNull();
} );

it( 'returns null when the child slot is missing', () => {
	const wrapper = h( Fragment, null, h( 'span', null ) ) as any;
	const child = h( 'b', null ) as any;
	const missing = h( 'i', null ) as any;
	expect( rebuildPathNode( wrapper, child, missing, child ) ).toBeNull();
} );
