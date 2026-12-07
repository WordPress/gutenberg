import { describe, expect, it } from 'vitest';
import { getActiveMinHeightStyle } from '../edit/min-height-style-state';

const DEFAULT_STATE = { viewport: 'default', pseudo: 'default' };
const MOBILE_STATE = { viewport: '@mobile', pseudo: 'default' };

describe( 'getActiveMinHeightStyle', () => {
	it( 'reads the default minimum height in the default state', () => {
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
			hasAspectRatio: false,
		} );
	} );

	it( 'falls back to the default values when the viewport has none', () => {
		expect(
			getActiveMinHeightStyle(
				{ dimensions: { minHeight: '300px', aspectRatio: '16/9' } },
				MOBILE_STATE
			)
		).toEqual( {
			minHeight: '300px',
			hasAspectRatio: true,
		} );
	} );

	it( 'lets a viewport aspect ratio and minimum height unset each other', () => {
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
			hasAspectRatio: true,
		} );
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
			hasAspectRatio: false,
		} );
	} );

	it( 'does not treat an `auto` aspect ratio as an aspect ratio', () => {
		expect(
			getActiveMinHeightStyle(
				{ dimensions: { aspectRatio: 'auto' } },
				DEFAULT_STATE
			)
		).toEqual( {
			minHeight: undefined,
			hasAspectRatio: false,
		} );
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
			hasAspectRatio: false,
		} );
	} );

	it( 'lets a viewport `auto` aspect ratio override the default aspect ratio', () => {
		expect(
			getActiveMinHeightStyle(
				{
					dimensions: { aspectRatio: '16/9' },
					'@mobile': { dimensions: { aspectRatio: 'auto' } },
				},
				MOBILE_STATE
			)
		).toEqual( {
			minHeight: undefined,
			hasAspectRatio: false,
		} );
	} );
} );
