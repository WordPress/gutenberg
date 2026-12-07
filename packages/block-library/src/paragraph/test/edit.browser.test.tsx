import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-react';
import { act, screen, waitFor, within } from '@testing-library/react';
import {
	createBlock,
	getBlockTypes,
	parse,
	serialize,
	unregisterBlockType,
} from '@wordpress/blocks';
import {
	BlockEditorProvider,
	BlockInspector,
	privateApis as blockEditorPrivateApis,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { dispatch, select } from '@wordpress/data';
import { RawHTML, useState } from '@wordpress/element';
import {
	store as richTextStore,
	unregisterFormatType,
} from '@wordpress/rich-text';
import { registerCoreBlocks } from '@wordpress/block-library';
import type { ParagraphAttributes } from '../types';
import { unlock } from '../../lock-unlock';
import '../style.scss';
import '../editor.scss';
import '../../../../components/src/style.scss';
import '../../../../block-editor/src/style.scss';

const { ExperimentalBlockCanvas: BlockCanvas } = unlock(
	blockEditorPrivateApis
);

const CONTENT = 'Á pleasant afternoon.';
const initialViewport = { width: innerWidth, height: innerHeight };
const settings = {
	__experimentalFeatures: {
		typography: { dropCap: true },
		color: {
			custom: true,
			palette: {
				theme: [
					{ name: 'Accent', slug: 'accent', color: '#123456' },
					{ name: 'Paper', slug: 'paper', color: '#ffffff' },
				],
			},
		},
	},
	styles: [
		{
			// Twenty Twenty-One applies its drop cap rule after the block stylesheet.
			css: ':root { --wp--preset--color--accent: #123456; --wp--preset--color--paper: #ffffff; --heading--font-family: serif; --heading--font-weight: 100; --heading--font-size-h1: 70px; --wp--style--root--padding-left: 24px; --wp--style--root--padding-right: 16px; } .has-drop-cap:not(:focus)::first-letter { font-family: var(--heading--font-family); font-weight: var(--heading--font-weight); line-height: 0.66; text-transform: uppercase; font-style: normal; float: left; margin: 0.1em 0.1em 0 0; font-size: calc(1.2 * var(--heading--font-size-h1)); }',
		},
	],
};

async function setup(
	attributes: ParagraphAttributes,
	editorSettings = settings
) {
	const block = createBlock( 'core/paragraph', {
		content: CONTENT,
		...attributes,
	} );
	function TestEditor() {
		const [ blocks, setBlocks ] = useState( [ block ] );
		return (
			<BlockEditorProvider
				value={ blocks }
				onInput={ setBlocks }
				onChange={ setBlocks }
				useSubRegistry={ false }
				settings={ editorSettings }
			>
				<div style={ { display: 'flex', paddingBlockStart: 96 } }>
					<div style={ { flex: 1, minWidth: 0 } }>
						<BlockCanvas
							shouldIframe={ false }
							styles={ editorSettings.styles }
						/>
					</div>
					<div style={ { width: 280, flexShrink: 0 } }>
						<BlockInspector />
					</div>
				</div>
			</BlockEditorProvider>
		);
	}
	const view = await render( <TestEditor /> );
	await userEvent.click( screen.getByLabelText( 'Block: Paragraph' ) );
	const stylesTab = screen.queryByRole( 'tab', { name: 'Styles' } );
	if ( stylesTab ) {
		await userEvent.click( stylesTab );
	}
	return view;
}

describe( 'Paragraph drop cap', () => {
	beforeEach( () => registerCoreBlocks() );
	afterEach( async () => {
		await cleanup();
		await page.viewport( initialViewport.width, initialViewport.height );
		getBlockTypes().forEach( ( { name } ) => unregisterBlockType( name ) );
		select( richTextStore )
			.getFormatTypes()
			.forEach( ( { name } ) => unregisterFormatType( name ) );
	} );

	test( 'preserves the saved markup of existing drop cap paragraphs', () => {
		const original = `<!-- wp:paragraph {"dropCap":true} -->\n<p class="has-drop-cap">${ CONTENT }</p>\n<!-- /wp:paragraph -->`;
		const blocks = parse( original );
		expect( blocks[ 0 ].isValid ).toBe( true );
		expect( serialize( blocks ) ).toBe( original );
	} );

	test( 'makes the Large layout larger than the default drop cap', async () => {
		await render(
			<>
				<p className="has-drop-cap">{ CONTENT }</p>
				<p className="has-drop-cap has-drop-cap-large">{ CONTENT }</p>
			</>
		);
		const [ defaultParagraph, largeParagraph ] =
			screen.getAllByText( CONTENT );

		expect(
			parseFloat(
				getComputedStyle( largeParagraph, '::first-letter' ).fontSize
			)
		).toBeGreaterThan(
			parseFloat(
				getComputedStyle( defaultParagraph, '::first-letter' ).fontSize
			)
		);
	} );

	test.each( [
		{
			direction: 'ltr' as const,
			viewport: 1400,
			column: 320,
			padding: '20px',
		},
		{
			direction: 'rtl' as const,
			viewport: 1400,
			column: 320,
			padding: '0',
		},
		{ direction: 'ltr' as const, viewport: 390, column: 358, padding: '0' },
		{
			direction: 'rtl' as const,
			viewport: 390,
			column: 358,
			padding: '20px',
		},
	] )(
		'keeps a padded Hanging initial inside a $column\u200bpx $direction column at $viewport\u200bpx',
		async ( { direction, viewport, column, padding } ) => {
			await page.viewport( viewport, 900 );
			const markup = serialize( [
				createBlock( 'core/paragraph', {
					content: CONTENT,
					dropCap: true,
					dropCapOptions: { preset: 'hanging' },
					direction,
					style: {
						color: { background: '#eeeeee' },
						spacing: { padding: { left: padding, right: padding } },
					},
				} ),
			] );
			await render(
				<>
					<style>{ 'body { margin: 0; }' }</style>
					<div
						style={ {
							display: 'flex',
							justifyContent:
								direction === 'ltr' ? 'flex-start' : 'flex-end',
							paddingInline: 16,
						} }
					>
						<div style={ { width: column } }>
							<RawHTML>{ markup }</RawHTML>
						</div>
					</div>
				</>
			);
			const paragraph = screen.getByText( CONTENT );
			const range = document.createRange();
			range.selectNodeContents( paragraph );
			const bounds = range.getBoundingClientRect();
			expect( bounds.left ).toBeGreaterThanOrEqual( 16 );
			expect( bounds.right ).toBeLessThanOrEqual( innerWidth - 16 );
			expect( parse( markup )[ 0 ].isValid ).toBe( true );
		}
	);

	test( 'keeps a Hanging paragraph as wide as its centered column', async () => {
		const markup = serialize( [
			createBlock( 'core/paragraph', {
				content: CONTENT,
				dropCap: true,
				dropCapOptions: { preset: 'hanging' },
			} ),
			createBlock( 'core/paragraph', { content: 'Plain paragraph.' } ),
		] );
		await render(
			<>
				<style>
					{ '.column p { max-width: 300px; margin-inline: auto; }' }
				</style>
				<div className="column" style={ { width: 600 } }>
					<RawHTML>{ markup }</RawHTML>
				</div>
			</>
		);
		const hanging = screen.getByText( CONTENT ).getBoundingClientRect();
		const plain = screen
			.getByText( 'Plain paragraph.' )
			.getBoundingClientRect();
		expect( hanging.left ).toBeCloseTo( plain.left, 0 );
		expect( hanging.width ).toBeCloseTo( plain.width, 0 );
	} );

	test.each( [
		{ name: 'Large', dropCapOptions: { preset: 'large' as const } },
		{
			name: 'Default with a background',
			dropCapOptions: { backgroundColor: '#123456' },
		},
	] )(
		'keeps a $name initial inside a one-line paragraph',
		async ( { dropCapOptions } ) => {
			const markup = serialize( [
				createBlock( 'core/paragraph', {
					content: CONTENT,
					dropCap: true,
					dropCapOptions,
				} ),
			] );
			await render(
				<div style={ { width: 600 } }>
					<RawHTML>{ markup }</RawHTML>
				</div>
			);
			const paragraph = screen.getByText( CONTENT );
			const firstLetter = getComputedStyle( paragraph, '::first-letter' );
			expect(
				paragraph.getBoundingClientRect().height
			).toBeGreaterThanOrEqual(
				parseFloat( firstLetter.lineHeight ) +
					parseFloat( firstLetter.paddingTop ) +
					parseFloat( firstLetter.paddingBottom )
			);
		}
	);

	test( 'reserves the Hanging gutter over smaller block padding in the editor and saved markup', async () => {
		await setup( {
			dropCap: true,
			dropCapOptions: { preset: 'hanging' },
			style: { spacing: { padding: { left: '8px', top: '4px' } } },
		} );
		const paragraph = screen.getByLabelText( 'Block: Paragraph' );
		const fontSize = parseFloat( getComputedStyle( paragraph ).fontSize );
		expect(
			parseFloat( getComputedStyle( paragraph ).paddingLeft )
		).toBeCloseTo( 6.72 * fontSize, 0 );
		expect( serialize( select( blockEditorStore ).getBlocks() ) ).toContain(
			'style="padding-top:4px;padding-left:max(6.72em, 8px)"'
		);
		expect(
			serialize( [
				createBlock( 'core/paragraph', {
					content: CONTENT,
					dropCap: true,
					dropCapOptions: { preset: 'hanging' },
					style: { spacing: { padding: '8px' } },
				} ),
			] )
		).toContain( 'style="padding:8px 8px 8px max(6.72em, 8px)"' );
	} );

	test.each( [ 220, 540 ] )(
		'keeps the options flyout below the header when its button is at y=%ipx',
		async ( triggerTop ) => {
			await page.viewport( 1400, 900 );
			await setup(
				{ dropCap: true },
				{
					...settings,
					__experimentalFeatures: {
						...settings.__experimentalFeatures,
						color: {
							...settings.__experimentalFeatures.color,
							palette: {
								theme: Array.from(
									{ length: 30 },
									( _, index ) => ( {
										name: `Color ${ index }`,
										slug: `color-${ index }`,
										color: '#123456',
									} )
								),
							},
						},
					},
				}
			);
			const button = screen.getByRole( 'button', {
				name: 'Drop cap options',
			} );
			// Reproduce a sidebar trigger below the editor header with a tall palette.
			await render(
				<style>{ `.block-library-paragraph__drop-cap-control { position: fixed; right: 16px; top: ${ triggerTop }px; }` }</style>
			);
			await userEvent.click( button );
			const popover = screen.getByLabelText( 'Drop cap options', {
				selector: '.components-popover',
			} );
			await waitFor( () => {
				expect( popover ).toHaveClass( 'is-positioned' );
			} );
			const originalBounds = popover.getBoundingClientRect();
			expect( originalBounds.top ).toBeGreaterThanOrEqual( 96 );
			expect( originalBounds.top ).toBeCloseTo(
				button.getBoundingClientRect().top,
				0
			);
			expect( originalBounds.bottom ).toBeLessThanOrEqual( innerHeight );
			expect( originalBounds.right ).toBeLessThan(
				button.getBoundingClientRect().left
			);

			for ( const layout of [
				'Small',
				'Large',
				'Raised',
				'Hanging',
				'Default',
			] ) {
				await userEvent.click(
					within( popover ).getByRole( 'radio', { name: layout } )
				);
				await waitFor( () => {
					const bounds = popover.getBoundingClientRect();
					expect( bounds.top ).toBeCloseTo( originalBounds.top, 0 );
					expect( bounds.left ).toBeCloseTo( originalBounds.left, 0 );
					expect( button.getBoundingClientRect().width ).toBe( 40 );
					expect( button.getBoundingClientRect().height ).toBe( 40 );
				} );
			}
		}
	);

	test( 'applies custom drop cap appearance in the editor and after save and reload', async () => {
		const view = await setup( {
			dropCap: true,
			style: { color: { background: '#eeeeee' } },
		} );
		const paragraph = screen.getByLabelText( 'Block: Paragraph' );
		await userEvent.click(
			screen.getByRole( 'button', { name: 'Drop cap options' } )
		);
		expect(
			screen.getByRole( 'radio', { name: 'Default' } )
		).toBeChecked();
		const defaultSize = parseFloat(
			getComputedStyle( paragraph, '::first-letter' ).fontSize
		);
		await userEvent.click(
			screen.getByRole( 'radio', { name: 'Raised' } )
		);
		expect( getComputedStyle( paragraph, '::first-letter' ).float ).toBe(
			'none'
		);
		await userEvent.click( screen.getByRole( 'radio', { name: 'Large' } ) );
		expect(
			parseFloat(
				getComputedStyle( paragraph, '::first-letter' ).fontSize
			)
		).toBeGreaterThan( defaultSize );
		await userEvent.click(
			screen.getByRole( 'radio', { name: 'Hanging' } )
		);
		const hangingStyles = getComputedStyle( paragraph, '::first-letter' );
		const hangingOffset = -0.8 * parseFloat( hangingStyles.fontSize );
		expect( parseFloat( hangingStyles.marginInlineStart ) ).toBeCloseTo(
			hangingOffset
		);
		const clientId = select( blockEditorStore ).getBlocks()[ 0 ].clientId;
		await act( async () => {
			await dispatch( blockEditorStore ).updateBlockAttributes(
				clientId,
				{
					direction: 'rtl',
				}
			);
		} );
		expect(
			parseFloat(
				getComputedStyle( paragraph, '::first-letter' )
					.marginInlineStart
			)
		).toBeCloseTo( hangingOffset );
		await act( async () => {
			await dispatch( blockEditorStore ).updateBlockAttributes(
				clientId,
				{
					direction: undefined,
				}
			);
		} );
		paragraph.style.setProperty( '--wp--style--root--padding-left', '0px' );
		expect(
			parseFloat(
				getComputedStyle( paragraph, '::first-letter' )
					.marginInlineStart
			)
		).toBeCloseTo( hangingOffset );
		paragraph.style.removeProperty( '--wp--style--root--padding-left' );
		expect( getComputedStyle( paragraph ).overflow ).toBe( 'visible' );
		await userEvent.click( screen.getByRole( 'radio', { name: 'Small' } ) );
		expect(
			parseFloat(
				getComputedStyle( paragraph, '::first-letter' ).fontSize
			)
		).toBeLessThan( defaultSize );
		await userEvent.keyboard( '{Escape}' );
		expect(
			screen.getByRole( 'button', { name: 'Drop cap options' } )
		).toHaveFocus();
		await userEvent.click(
			screen.getByRole( 'checkbox', { name: 'Drop cap' } )
		);
		expect( paragraph ).not.toHaveClass( 'has-drop-cap' );
		await userEvent.click(
			screen.getByRole( 'button', { name: 'Drop cap options' } )
		);
		await userEvent.click(
			within( screen.getByRole( 'group', { name: 'Text' } ) ).getByRole(
				'option',
				{ name: /Accent/ }
			)
		);
		await userEvent.click(
			within(
				screen.getByRole( 'group', { name: 'Background' } )
			).getByRole( 'option', { name: /Paper/ } )
		);
		await userEvent.fill(
			screen.getByRole( 'spinbutton', { name: 'Radius (px)' } ),
			'12'
		);
		await userEvent.keyboard( '{Escape}' );
		await waitFor( () => {
			const firstLetter = getComputedStyle( paragraph, '::first-letter' );
			expect( firstLetter.color ).toBe( 'rgb(18, 52, 86)' );
			expect( firstLetter.backgroundColor ).toBe( 'rgb(255, 255, 255)' );
			expect( firstLetter.borderRadius ).toBe( '12px' );
			const context = document
				.createElement( 'canvas' )
				.getContext( '2d' )!;
			context.font = `${ firstLetter.fontStyle } ${ firstLetter.fontWeight } ${ firstLetter.fontSize } ${ firstLetter.fontFamily }`;
			const glyph = context.measureText( CONTENT[ 0 ] );
			const lineHeight = parseFloat( firstLetter.lineHeight );
			const paddingTop = parseFloat( firstLetter.paddingTop );
			const paddingBottom = parseFloat( firstLetter.paddingBottom );
			// Engines position first-letter baselines differently; compare the available height with the glyph.
			expect(
				lineHeight + paddingTop + paddingBottom
			).toBeGreaterThanOrEqual(
				glyph.actualBoundingBoxAscent + glyph.actualBoundingBoxDescent
			);
		} );

		const saved = serialize( select( blockEditorStore ).getBlocks() );
		const reloaded = parse( saved );
		expect( reloaded[ 0 ].isValid ).toBe( true );
		expect( reloaded[ 0 ].attributes.dropCapOptions ).toEqual( {
			preset: 'small',
			color: 'var(--wp--preset--color--accent)',
			backgroundColor: 'var(--wp--preset--color--paper)',
			borderRadius: 12,
		} );
		expect( serialize( reloaded ) ).toBe( saved );
		await view.unmount();
		await setup( reloaded[ 0 ].attributes );
		const firstLetter = getComputedStyle(
			screen.getByLabelText( 'Block: Paragraph' ),
			'::first-letter'
		);
		expect( firstLetter.color ).toBe( 'rgb(18, 52, 86)' );
		expect( firstLetter.backgroundColor ).toBe( 'rgb(255, 255, 255)' );
		expect( firstLetter.borderRadius ).toBe( '12px' );
		await userEvent.click(
			screen.getByRole( 'button', { name: 'Drop cap options' } )
		);
		await userEvent.click(
			screen.getByRole( 'radio', { name: 'Default' } )
		);
		expect(
			select( blockEditorStore ).getBlocks()[ 0 ].attributes
				.dropCapOptions
		).toEqual( {
			color: 'var(--wp--preset--color--accent)',
			backgroundColor: 'var(--wp--preset--color--paper)',
			borderRadius: 12,
		} );
		expect(
			parseFloat(
				getComputedStyle(
					screen.getByLabelText( 'Block: Paragraph' ),
					'::first-letter'
				).fontSize
			)
		).toBe( defaultSize );
		await userEvent.click(
			within( screen.getByRole( 'group', { name: 'Text' } ) ).getByRole(
				'button',
				{
					name: 'Clear',
				}
			)
		);
		await userEvent.click(
			within(
				screen.getByRole( 'group', { name: 'Background' } )
			).getByRole( 'button', {
				name: 'Clear',
			} )
		);
		await userEvent.click(
			screen.getByRole( 'button', { name: /^Reset$/ } )
		);
		expect(
			select( blockEditorStore ).getBlocks()[ 0 ].attributes
				.dropCapOptions
		).toBeUndefined();
	} );

	test( 'clears custom drop cap settings when typography is reset', async () => {
		await setup( {
			dropCap: true,
			dropCapOptions: {
				preset: 'small',
				color: '#123456',
				backgroundColor: '#ffffff',
				borderRadius: 12,
			},
		} );
		await userEvent.click(
			screen.getByRole( 'button', { name: 'Typography options' } )
		);
		await userEvent.click(
			screen.getByRole( 'menuitem', { name: 'Reset all' } )
		);
		expect( screen.getByLabelText( 'Block: Paragraph' ) ).not.toHaveClass(
			'has-drop-cap'
		);
		expect( serialize( select( blockEditorStore ).getBlocks() ) ).toBe(
			`<!-- wp:paragraph -->\n<p>${ CONTENT }</p>\n<!-- /wp:paragraph -->`
		);
	} );
} );
