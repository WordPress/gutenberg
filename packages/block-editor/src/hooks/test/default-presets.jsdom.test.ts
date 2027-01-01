import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
	createBlock,
	parse,
	registerBlockType,
	serialize,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import color from '../color';
import fontSize from '../font-size';

vi.mock(
	import( '../../components/use-settings' ),
	async ( importOriginal ) => ( {
		...( await importOriginal() ),
		useSettings: () => [
			[ { name: 'Large', slug: 'large', size: '32px' } ],
			[],
			[],
		],
	} )
);

const name = 'test/default-presets';

beforeEach( () => {
	registerBlockType( name, {
		apiVersion: 3,
		title: 'Test block',
		category: 'design',
		save: () => null,
		supports: {
			color: { text: true, background: true },
			typography: { fontSize: true },
		},
		attributes: {
			style: { type: 'object' },
			textColor: { type: 'string', default: 'secondary' },
			backgroundColor: { type: 'string', default: 'primary' },
			fontSize: { type: 'string', default: 'large' },
		},
	} as unknown as BlockConfiguration );
} );

afterEach( () => {
	unregisterBlockType( name );
} );

function getProps( attributes: Record< string, unknown > ) {
	const { result } = renderHook( () => ( {
		color: color.useBlockProps( { name, ...attributes } ),
		font: fontSize.useBlockProps( { name, ...attributes } ),
	} ) );
	return result.current;
}

it( 'keeps custom colors and font size after reloading a block with preset defaults', () => {
	const style = {
		color: { text: '#123456', background: '#abcdef' },
		typography: { fontSize: '56px' },
	};
	const saved = serialize( createBlock( name, { style } ) );
	const [ block ] = parse( saved );
	expect( block.isValid ).toBe( true );
	expect( serialize( block ) ).toBe( saved );
	const props = getProps( block.attributes );
	expect( props.color.className ).not.toContain( 'has-secondary-color' );
	expect( props.color.className ).not.toContain(
		'has-primary-background-color'
	);
	expect( props.font?.className ).toBeUndefined();
	expect( props.font?.style?.fontSize ).toBe( '56px' );
} );

it( 'still applies preset defaults when there is no custom value', () => {
	const props = getProps( createBlock( name ).attributes );
	expect( props.color.className ).toContain( 'has-secondary-color' );
	expect( props.color.className ).toContain( 'has-primary-background-color' );
	expect( props.font?.className ).toBe( 'has-large-font-size' );
	expect( props.font?.style?.fontSize ).toBe( '32px' );
} );

it( 'preserves an explicit non-default preset alongside a custom style', () => {
	const props = getProps( {
		textColor: 'accent',
		style: { color: { text: '#123456' } },
	} );
	expect( props.color.className ).toContain( 'has-accent-color' );
} );
