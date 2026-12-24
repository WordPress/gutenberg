import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { render } from '@testing-library/react';
import type { BlockEditProps } from '@wordpress/blocks';
import { dispatch } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import HeadingEdit from '../edit';
import { generateAnchor } from '../autogenerate-anchors';
import type { HeadingAttributes } from '../types';

vi.mock( import( '../autogenerate-anchors' ), { spy: true } );

const setAttributes = vi.fn();

const getProps = ( attributes: Partial< HeadingAttributes > ) =>
	( {
		name: 'core/heading',
		clientId: 'heading-client-id',
		isSelected: true,
		context: {},
		className: '',
		attributes: { level: 2, ...attributes },
		setAttributes,
	} ) as unknown as BlockEditProps< HeadingAttributes >;

describe( 'Heading block edit', () => {
	beforeAll( () => {
		dispatch( blockEditorStore ).updateSettings( {
			generateAnchors: true,
		} );
	} );

	beforeEach( () => {
		setAttributes.mockClear();
		vi.mocked( generateAnchor ).mockReturnValue( 'hello-world' );
	} );

	test( 'should generate an anchor for a heading with content but no anchor', () => {
		const { unmount } = render(
			<HeadingEdit { ...getProps( { content: 'Hello world' } ) } />
		);
		expect( setAttributes ).toHaveBeenCalledWith( {
			anchor: 'hello-world',
		} );
		unmount();
	} );

	test( 'should not generate the anchor again after it is cleared', () => {
		const { rerender, unmount } = render(
			<HeadingEdit
				{ ...getProps( {
					content: 'Hello world',
					anchor: 'hello-world',
				} ) }
			/>
		);
		rerender(
			<HeadingEdit { ...getProps( { content: 'Hello world' } ) } />
		);
		expect( setAttributes ).not.toHaveBeenCalled();
		unmount();
	} );
} );
