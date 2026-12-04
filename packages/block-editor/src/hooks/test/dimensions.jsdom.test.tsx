import { afterEach, describe, expect, it } from 'vitest';
import {
	getBlockType,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import dimensions from '../dimensions';
import { getDimensionsClassesAndStyles } from '../use-dimensions-props';

describe( 'getDimensionsClassesAndStyles', () => {
	it( 'should return empty className and style when no dimensions attributes are provided', () => {
		const attributes = { style: {} };
		expect( getDimensionsClassesAndStyles( attributes ) ).toEqual( {
			className: undefined,
			style: {},
		} );
	} );

	it( 'should return has-aspect-ratio className and aspectRatio style', () => {
		const attributes = {
			style: {
				dimensions: {
					aspectRatio: '16/9',
				},
			},
		};
		expect( getDimensionsClassesAndStyles( attributes ) ).toEqual( {
			className: 'has-aspect-ratio',
			style: {
				aspectRatio: '16/9',
			},
		} );
	} );

	it( 'should not return has-aspect-ratio className for the default aspect ratio', () => {
		const attributes = {
			style: {
				dimensions: {
					aspectRatio: 'auto',
				},
			},
		};
		expect( getDimensionsClassesAndStyles( attributes ) ).toEqual( {
			className: undefined,
			style: {
				aspectRatio: 'auto',
			},
		} );
	} );

	it( 'should return width style', () => {
		const attributes = {
			style: {
				dimensions: {
					width: '100%',
				},
			},
		};
		expect( getDimensionsClassesAndStyles( attributes ) ).toEqual( {
			className: undefined,
			style: {
				width: '100%',
			},
		} );
	} );

	it( 'should return height style', () => {
		const attributes = {
			style: {
				dimensions: {
					height: '500px',
				},
			},
		};
		expect( getDimensionsClassesAndStyles( attributes ) ).toEqual( {
			className: undefined,
			style: {
				height: '500px',
			},
		} );
	} );

	it( 'should return minHeight style', () => {
		const attributes = {
			style: {
				dimensions: {
					minHeight: '300px',
				},
			},
		};
		expect( getDimensionsClassesAndStyles( attributes ) ).toEqual( {
			className: undefined,
			style: {
				minHeight: '300px',
			},
		} );
	} );

	it( 'should return minWidth style', () => {
		const attributes = {
			style: {
				dimensions: {
					minWidth: '200px',
				},
			},
		};
		expect( getDimensionsClassesAndStyles( attributes ) ).toEqual( {
			className: undefined,
			style: {
				minWidth: '200px',
			},
		} );
	} );

	it( 'should return all dimension styles when multiple are provided', () => {
		const attributes = {
			style: {
				dimensions: {
					aspectRatio: '4/3',
					width: '100%',
				},
			},
		};
		expect( getDimensionsClassesAndStyles( attributes ) ).toEqual( {
			className: 'has-aspect-ratio',
			style: {
				aspectRatio: '4/3',
				width: '100%',
			},
		} );
	} );

	it( 'should convert preset width value to CSS var', () => {
		const attributes = {
			style: {
				dimensions: {
					width: 'var:preset|dimension|custom-width',
				},
			},
		};
		expect( getDimensionsClassesAndStyles( attributes ) ).toEqual( {
			className: undefined,
			style: {
				width: 'var(--wp--preset--dimension--custom-width)',
			},
		} );
	} );
} );

describe( 'useBlockProps', () => {
	const blockName = 'test/dimensions-with-aspect-ratio';

	afterEach( () => {
		if ( getBlockType( blockName ) ) {
			unregisterBlockType( blockName );
		}
	} );

	const registerDimensionsBlock = () =>
		registerBlockType( blockName, {
			apiVersion: 3,
			title: 'Dimensions with aspect ratio',
			category: 'text',
			attributes: {},
			supports: {
				dimensions: {
					aspectRatio: true,
				},
			},
		} );

	it( 'unsets height styles when aspect ratio is explicit', () => {
		registerDimensionsBlock();

		expect(
			dimensions.useBlockProps( {
				name: blockName,
				style: {
					dimensions: {
						aspectRatio: '16/9',
					},
				},
			} )
		).toEqual( {
			className: 'has-aspect-ratio',
			style: {
				minHeight: 'unset',
				height: 'unset',
			},
		} );
	} );

	it( 'does not unset height styles when aspect ratio is the default', () => {
		registerDimensionsBlock();

		expect(
			dimensions.useBlockProps( {
				name: blockName,
				style: {
					dimensions: {
						aspectRatio: 'auto',
					},
				},
			} )
		).toEqual( {
			className: '',
			style: {},
		} );
	} );
} );
