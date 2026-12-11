import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render } from '@testing-library/react';
import { useBlockProps } from '@wordpress/block-editor';
import type { BlockEditProps } from '@wordpress/blocks';
import SeparatorEdit from '../edit';
import type { SeparatorAttributes } from '../types';

vi.mock( import( '@wordpress/block-editor' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		...actual,
		useBlockProps: Object.assign( vi.fn(), {
			save: actual.useBlockProps.save,
		} ),
	};
} );

const defaultAttributes: SeparatorAttributes = {
	backgroundColor: undefined,
	opacity: 'alpha-channel',
	style: {},
	className: '',
	tagName: 'hr',
};
const defaultProps: BlockEditProps< SeparatorAttributes > = {
	name: 'core/separator',
	clientId: 'client-id',
	isSelected: false,
	context: {},
	className: '',
	attributes: defaultAttributes,
	setAttributes: vi.fn(),
};

describe( 'Separator block edit method', () => {
	beforeEach( () => {
		vi.mocked( useBlockProps ).mockClear();
	} );

	test( 'should add the has-alpha-channel-opacity class and no inline styles by default', () => {
		render( <SeparatorEdit { ...defaultProps } /> );
		expect( useBlockProps ).toHaveBeenCalledWith( {
			className: 'has-alpha-channel-opacity',
			style: undefined,
		} );
	} );

	test( 'should add has-css-opacity class and no inline styles for deprecated block with no color specified', () => {
		const props = {
			...defaultProps,
			attributes: { ...defaultAttributes, opacity: 'css' },
		};
		render( <SeparatorEdit { ...props } /> );
		expect( useBlockProps ).toHaveBeenCalledWith( {
			className: 'has-css-opacity',
			style: undefined,
		} );
	} );

	test( 'should add inline background style for block without dots style selected and custom color specified', () => {
		const props = {
			...defaultProps,
			attributes: {
				...defaultAttributes,
				style: { color: { background: '#ff0000' } },
			},
		};
		render( <SeparatorEdit { ...props } /> );
		expect( useBlockProps ).toHaveBeenCalledWith( {
			// For backwards compatibility the has-text-color class is also added even though it is only needed for
			// is-style-dots as this class was always added to v1 blocks, so may be expected by themes and plugins.
			className:
				'has-text-color has-alpha-channel-opacity has-background',
			style: {
				backgroundColor: '#ff0000',
				color: '#ff0000',
			},
		} );
	} );

	test( 'should add inline color style for block with dots style selected and custom color specified', () => {
		const props = {
			...defaultProps,
			attributes: {
				...defaultAttributes,
				className: 'is-style-dots',
				style: { color: { background: '#ff0000' } },
			},
		};
		render( <SeparatorEdit { ...props } /> );
		expect( useBlockProps ).toHaveBeenCalledWith( {
			className:
				'has-text-color has-alpha-channel-opacity has-background',
			style: {
				backgroundColor: '#ff0000',
				color: '#ff0000',
			},
		} );
	} );

	test( 'should add color class when color from palette specified', () => {
		const props = {
			...defaultProps,
			attributes: {
				...defaultAttributes,
				backgroundColor: 'banana',
			},
		};
		render( <SeparatorEdit { ...props } /> );
		// Note that only the manual addition of the text color class can be checked as the
		// background color classes are added by useBlockProps which has to be mocked.
		expect( useBlockProps ).toHaveBeenCalledWith( {
			className:
				'has-text-color has-banana-color has-alpha-channel-opacity has-banana-background-color has-background',
			style: undefined,
		} );
	} );

	test( 'should show a custom gradient as the line', () => {
		const props = {
			...defaultProps,
			attributes: {
				...defaultAttributes,
				style: { color: { gradient: 'linear-gradient(red, blue)' } },
			},
		};
		render( <SeparatorEdit { ...props } /> );
		expect( useBlockProps ).toHaveBeenCalledWith( {
			className: 'has-alpha-channel-opacity has-background',
			style: {
				backgroundImage: 'linear-gradient(red, blue)',
				borderColor: 'transparent',
			},
		} );
	} );

	test.each( [
		[ 'preset', { gradient: 'vivid-cyan-blue-to-vivid-purple' } ],
		[
			'custom',
			{ style: { color: { gradient: 'linear-gradient(red, blue)' } } },
		],
	] )(
		'should drop the deprecated css opacity when a %s gradient is added',
		( _type, gradientAttributes ) => {
			const setAttributes = vi.fn();
			const props = {
				...defaultProps,
				setAttributes,
				attributes: { ...defaultAttributes, opacity: 'css' },
			};
			const { rerender } = render( <SeparatorEdit { ...props } /> );
			rerender(
				<SeparatorEdit
					{ ...props }
					attributes={ {
						...props.attributes,
						...gradientAttributes,
					} }
				/>
			);
			expect( setAttributes ).toHaveBeenCalledWith( {
				opacity: 'alpha-channel',
			} );
		}
	);
} );
