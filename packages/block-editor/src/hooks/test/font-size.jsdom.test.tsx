import { afterEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { addFilter, applyFilters, removeFilter } from '@wordpress/hooks';
import {
	getBlockTypes,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { Block, BlockConfiguration } from '@wordpress/blocks';
import _fontSize from '../font-size';

const noop = () => {};
const EMPTY_ARRAY: never[] = [];
const EMPTY_OBJECT = {};
const fontSizes = [
	{
		name: 'A larger font',
		size: '32px',
		slug: 'larger',
	},
];

function addUseSettingFilter(
	callback: ( result: unknown, path: string ) => unknown
) {
	addFilter(
		'blockEditor.useSetting.before',
		'test/useSetting.before',
		callback
	);
}

describe( 'useBlockProps', () => {
	const blockSettings = {
		apiVersion: 3,
		save: () => noop,
		category: 'text',
		title: 'font size title',
		name: 'test/font-size',
		supports: {
			typography: {
				fontSize: true,
			},
		},
	};

	afterEach( () => {
		getBlockTypes().forEach( ( block ) => {
			unregisterBlockType( block.name );
		} );
		removeFilter(
			'blockEditor.useSetting.before',
			'test/useSetting.before'
		);
	} );

	it( 'should return preset classname', () => {
		// The test block needs no attributes or edit.
		registerBlockType(
			blockSettings.name,
			blockSettings as unknown as BlockConfiguration
		);
		addUseSettingFilter( ( result, path ) => {
			if ( 'typography.fontSizes' === path ) {
				return fontSizes;
			}

			if ( 'typography.fluid' === path ) {
				return false;
			}

			if ( 'layout' === path ) {
				return EMPTY_OBJECT;
			}

			return result;
		} );

		const { result } = renderHook( () =>
			_fontSize.useBlockProps( {
				name: blockSettings.name,
				fontSize: 'larger',
			} )
		);
		// The block has a font size, so it gets a style.
		const { style, className } = result.current!;
		expect( className ).toBe( 'has-larger-font-size' );
		expect( style!.fontSize ).toBe( '32px' );

		removeFilter(
			'blockEditor.useSetting.before',
			'test/useSetting.before'
		);
	} );

	it( 'should return custom font size', () => {
		// The test block needs no attributes or edit.
		registerBlockType(
			blockSettings.name,
			blockSettings as unknown as BlockConfiguration
		);
		addUseSettingFilter( ( result, path ) => {
			if ( 'typography.fontSizes' === path ) {
				return EMPTY_ARRAY;
			}

			if ( 'typography.fluid' === path ) {
				return false;
			}

			if ( 'layout' === path ) {
				return EMPTY_OBJECT;
			}

			return result;
		} );

		const { result } = renderHook( () =>
			_fontSize.useBlockProps( {
				name: blockSettings.name,
				style: {
					typography: {
						fontSize: '28px',
					},
				},
			} )
		);
		// The block has a font size, so it gets a style.
		const { style } = result.current!;
		expect( style!.fontSize ).toBe( '28px' );

		removeFilter(
			'blockEditor.useSetting.before',
			'test/useSetting.before'
		);
	} );

	it( 'should convert custom font sizes to fluid', () => {
		// The test block needs no attributes or edit.
		registerBlockType(
			blockSettings.name,
			blockSettings as unknown as BlockConfiguration
		);
		addUseSettingFilter( ( result, path ) => {
			if ( 'typography.fontSizes' === path ) {
				return EMPTY_ARRAY;
			}

			if ( 'typography.fluid' === path ) {
				return true;
			}

			if ( 'layout' === path ) {
				return EMPTY_OBJECT;
			}

			return result;
		} );

		const { result } = renderHook( () =>
			_fontSize.useBlockProps( {
				name: blockSettings.name,
				style: {
					typography: {
						fontSize: '28px',
					},
				},
			} )
		);
		// The block has a font size, so it gets a style.
		const { style } = result.current!;
		expect( style!.fontSize ).toBe(
			'clamp(17.905px, 1.119rem + ((1vw - 3.2px) * 0.789), 28px)'
		);
	} );
} );

describe( 'transformed block', () => {
	const BLOCK_NAME = 'test/font-size-transform';
	const customFontSize = { typography: { fontSize: '28px' } };

	function makeBlock( name: string, attributes: Record< string, unknown > ) {
		return {
			clientId: name,
			name,
			isValid: true,
			attributes,
			innerBlocks: [],
		} as unknown as Block;
	}

	afterEach( () => {
		unregisterBlockType( BLOCK_NAME );
	} );

	it.each( [
		[ 'copies a font size slug', { fontSize: 'larger' }, 'larger' ],
		[
			'does not copy a number that the source uses for its own setting',
			{ fontSize: 20 },
			undefined,
		],
	] )( '%s', ( _label, attributes, expected ) => {
		// The test block needs no attributes or edit.
		registerBlockType( BLOCK_NAME, {
			apiVersion: 3,
			title: 'Test block',
			category: 'text',
			save: () => null,
			supports: { typography: { fontSize: true } },
		} as unknown as BlockConfiguration );
		const result = makeBlock( BLOCK_NAME, {} );
		const source = [
			makeBlock( 'test/source', {
				...attributes,
				style: customFontSize,
			} ),
		];

		const transformed = applyFilters(
			'blocks.switchToBlockType.transformedBlock',
			result,
			source,
			0,
			[ result ]
		) as Block;

		expect( transformed.attributes.fontSize ).toBe( expected );
		expect( transformed.attributes.style ).toEqual( customFontSize );
	} );
} );
