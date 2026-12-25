import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { render } from '@testing-library/react';
import {
	createBlock,
	parse,
	registerBlockType,
	serialize,
	type BlockEditProps,
} from '@wordpress/blocks';
import { dispatch } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import * as heading from '..';
import HeadingEdit from '../edit';
import { generateAnchor } from '../autogenerate-anchors';
import type { HeadingAttributes } from '../types';

vi.mock( import( '../autogenerate-anchors' ), { spy: true } );

let richTextOnChange: ( value: string ) => void;
vi.mock( import( '@wordpress/block-editor' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		...actual,
		RichText: ( ( props: { onChange: ( value: string ) => void } ) => {
			richTextOnChange = props.onChange;
			return null;
		} ) as unknown as typeof actual.RichText,
	};
} );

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
		registerBlockType(
			{ name: heading.name, ...heading.metadata },
			heading.settings
		);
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

	test( 'should not generate an anchor for a heading whose anchor was cleared', () => {
		const { unmount } = render(
			<HeadingEdit
				{ ...getProps( { content: 'Hello world', anchor: '' } ) }
			/>
		);
		expect( setAttributes ).not.toHaveBeenCalled();
		unmount();
	} );

	test( 'should not generate an anchor when typing after it was cleared', () => {
		const { unmount } = render(
			<HeadingEdit
				{ ...getProps( { content: 'Hello world', anchor: '' } ) }
			/>
		);
		richTextOnChange( 'Hello world again' );
		expect( setAttributes ).toHaveBeenCalledWith( {
			content: 'Hello world again',
		} );
		unmount();
	} );

	test( 'should keep a cleared anchor after a save and reload', () => {
		const html = serialize(
			createBlock( 'core/heading', { content: 'Hello', anchor: '' } )
		);
		expect( html ).not.toContain( 'id=' );
		const [ block ] = parse( html );
		expect( block.isValid ).toBe( true );
		expect( block.attributes.anchor ).toBe( '' );
	} );
} );
