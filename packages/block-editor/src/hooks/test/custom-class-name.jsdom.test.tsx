import { afterEach, describe, expect, it } from 'vitest';
import {
	createBlock,
	getBlockTypes,
	registerBlockType,
	switchToBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { applyFilters } from '@wordpress/hooks';
import customClassName from '../custom-class-name';

describe( 'custom className', () => {
	const getBlockSettings = () => ( {
		save: () => <div className="default" />,
		category: 'text',
		title: 'block title',
	} );
	const blockType = {
		...getBlockSettings(),
		name: 'core/test-block',
		icon: { src: 'block-default' },
		attributes: {},
	};

	describe( 'addAttribute()', () => {
		// Filters return `unknown`; this one returns the block settings.
		const addAttribute = applyFilters.bind(
			null,
			'blocks.registerBlockType'
		) as ( ...args: unknown[] ) => Record< string, unknown >;

		it( 'should do nothing if the block settings disable custom className support', () => {
			const settings = addAttribute( {
				...getBlockSettings(),
				supports: {
					customClassName: false,
				},
			} );

			expect( settings.attributes ).toBe( undefined );
		} );

		it( 'should assign a new custom className attribute', () => {
			const settings = addAttribute( getBlockSettings() );

			expect( settings.attributes ).toHaveProperty( 'className' );
		} );
	} );

	describe( 'addSaveProps', () => {
		it( 'should do nothing if the block settings do not define custom className support', () => {
			const attributes = { className: 'foo' };
			const extraProps = customClassName.addSaveProps(
				{},
				{
					...blockType,
					supports: {
						customClassName: false,
					},
				},
				attributes
			);

			expect( extraProps ).not.toHaveProperty( 'className' );
		} );

		it( 'should inject the custom className', () => {
			const attributes = { className: 'bar' };
			const extraProps = customClassName.addSaveProps(
				{ className: 'foo' },
				blockType,
				attributes
			);

			expect( extraProps.className ).toBe( 'foo bar' );
		} );
	} );

	describe( 'addTransforms', () => {
		afterEach( () => {
			getBlockTypes().forEach( ( block ) => {
				unregisterBlockType( block.name );
			} );
		} );

		const sourceFactories: Array<
			[ string, ( block: Block ) => Block | Block[] ]
		> = [
			[ 'a block', ( block ) => block ],
			[ 'an array of one block', ( block ) => [ block ] ],
		];

		it.each( sourceFactories )(
			'keeps the custom class when %s is switched to another block type',
			( _, getSource ) => {
				registerBlockType( 'core/test-from', {
					apiVersion: 3,
					title: 'From',
					category: 'common',
					transforms: {
						to: [
							{
								type: 'block',
								blocks: [ 'core/test-to' ],
								transform: () => createBlock( 'core/test-to' ),
							},
						],
					},
					save: () => null,
				} );
				registerBlockType( 'core/test-to', {
					apiVersion: 3,
					title: 'To',
					category: 'common',
					save: () => null,
				} );

				const transformed = switchToBlockType(
					getSource(
						createBlock( 'core/test-from', { className: 'extra' } )
					),
					'core/test-to'
				);

				expect( transformed?.[ 0 ].attributes.className ).toBe(
					'extra'
				);
			}
		);
	} );
} );
