import { describe, expect, it } from 'vitest';
import {
	getActiveMinHeightStyle,
	setActiveMinHeight,
} from '../edit/min-height-style-state';

const DEFAULT_STATE = { viewport: 'default', pseudo: 'default' };
const MOBILE_STATE = { viewport: '@mobile', pseudo: 'default' };

describe( 'getActiveMinHeightStyle', () => {
	it( 'reads the default minimum height when no viewport is selected', () => {
		expect(
			getActiveMinHeightStyle(
				{
					dimensions: { minHeight: '300px' },
					'@mobile': { dimensions: { minHeight: '100px' } },
				},
				DEFAULT_STATE
			)
		).toEqual( {
			minHeight: '300px',
			isMinHeightInherited: false,
			hasAspectRatio: false,
		} );
	} );

	it( 'reads the minimum height of the selected viewport', () => {
		expect(
			getActiveMinHeightStyle(
				{
					dimensions: { minHeight: '300px' },
					'@mobile': { dimensions: { minHeight: '100px' } },
				},
				MOBILE_STATE
			)
		).toEqual( {
			minHeight: '100px',
			isMinHeightInherited: false,
			hasAspectRatio: false,
		} );
	} );

	it( 'reads the viewport minimum height when a pseudo state is selected', () => {
		expect(
			getActiveMinHeightStyle(
				{
					dimensions: { minHeight: '300px' },
					'@mobile': { dimensions: { minHeight: '100px' } },
				},
				{ viewport: '@mobile', pseudo: ':hover' }
			)
		).toEqual( {
			minHeight: '100px',
			isMinHeightInherited: false,
			hasAspectRatio: false,
		} );
	} );

	it( 'falls back to the default values when the viewport has none', () => {
		expect(
			getActiveMinHeightStyle(
				{ dimensions: { minHeight: '300px' } },
				MOBILE_STATE
			)
		).toEqual( {
			minHeight: '300px',
			isMinHeightInherited: true,
			hasAspectRatio: false,
		} );
		expect(
			getActiveMinHeightStyle(
				{ dimensions: { aspectRatio: '16/9' } },
				MOBILE_STATE
			)
		).toEqual( {
			minHeight: undefined,
			isMinHeightInherited: false,
			hasAspectRatio: true,
		} );
	} );

	it( 'applies a viewport aspect ratio over the default minimum height', () => {
		expect(
			getActiveMinHeightStyle(
				{
					dimensions: { minHeight: '300px' },
					'@mobile': { dimensions: { aspectRatio: '1' } },
				},
				MOBILE_STATE
			)
		).toEqual( {
			minHeight: undefined,
			isMinHeightInherited: false,
			hasAspectRatio: true,
		} );
	} );

	it( 'drops the default aspect ratio when the viewport sets a minimum height', () => {
		expect(
			getActiveMinHeightStyle(
				{
					dimensions: { aspectRatio: '16/9' },
					'@mobile': { dimensions: { minHeight: '100px' } },
				},
				MOBILE_STATE
			)
		).toEqual( {
			minHeight: '100px',
			isMinHeightInherited: false,
			hasAspectRatio: false,
		} );
	} );

	it( 'ignores an auto aspect ratio in the viewport', () => {
		expect(
			getActiveMinHeightStyle(
				{
					dimensions: { minHeight: '300px' },
					'@mobile': { dimensions: { aspectRatio: 'auto' } },
				},
				MOBILE_STATE
			)
		).toEqual( {
			minHeight: '300px',
			isMinHeightInherited: true,
			hasAspectRatio: false,
		} );
	} );
} );

describe( 'setActiveMinHeight', () => {
	it( 'sets the default minimum height when no viewport is selected', () => {
		expect(
			setActiveMinHeight(
				{
					dimensions: { minHeight: '300px', minWidth: '50px' },
					'@mobile': { dimensions: { minHeight: '100px' } },
				},
				DEFAULT_STATE,
				'400px'
			)
		).toEqual( {
			dimensions: { minHeight: '400px', minWidth: '50px' },
			'@mobile': { dimensions: { minHeight: '100px' } },
		} );
	} );

	it( 'sets the minimum height of the selected viewport only', () => {
		expect(
			setActiveMinHeight(
				{ dimensions: { minHeight: '300px' } },
				MOBILE_STATE,
				'120px'
			)
		).toEqual( {
			dimensions: { minHeight: '300px' },
			'@mobile': { dimensions: { minHeight: '120px' } },
		} );
	} );

	it( 'keeps the other viewport styles and the pseudo states', () => {
		expect(
			setActiveMinHeight(
				{
					'@mobile': {
						color: { text: 'red' },
						dimensions: { minWidth: '10px' },
						':hover': { color: { text: 'blue' } },
					},
				},
				{ viewport: '@mobile', pseudo: ':hover' },
				'120px'
			)
		).toEqual( {
			'@mobile': {
				color: { text: 'red' },
				dimensions: { minWidth: '10px', minHeight: '120px' },
				':hover': { color: { text: 'blue' } },
			},
		} );
	} );

	it( 'removes the aspect ratio of the same viewport when asked', () => {
		expect(
			setActiveMinHeight(
				{
					dimensions: { aspectRatio: '16/9' },
					'@mobile': { dimensions: { aspectRatio: '1' } },
				},
				MOBILE_STATE,
				'100vh',
				true
			)
		).toEqual( {
			dimensions: { aspectRatio: '16/9' },
			'@mobile': { dimensions: { minHeight: '100vh' } },
		} );
	} );

	it( 'removes the viewport minimum height', () => {
		expect(
			setActiveMinHeight(
				{
					dimensions: { minHeight: '300px' },
					'@mobile': { dimensions: { minHeight: '100px' } },
				},
				MOBILE_STATE,
				undefined
			)
		).toEqual( { dimensions: { minHeight: '300px' } } );
	} );
} );
