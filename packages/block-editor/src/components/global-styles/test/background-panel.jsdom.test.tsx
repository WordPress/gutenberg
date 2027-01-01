import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';
import BackgroundPanel, {
	hasBackgroundImageValue,
	hasBackgroundGradientValue,
	hasBackgroundColorValue,
	hasLegacyColorGradientValue,
} from '../background-panel';
import type { PanelStyle, StyleSettings } from '../types';

globalThis.wpVitest.mockMatchMedia();

globalThis.wpVitest.mockResizeObserver();

// Scoped to the panel: the notice is also announced into a body live region.
const clipsToTextNotice = ( container: HTMLElement ) =>
	within( container ).queryByText( /clips the background to the text/ );

describe( 'hasBackgroundImageValue', () => {
	it( 'should return `true` when id and url exist', () => {
		expect(
			hasBackgroundImageValue( {
				background: { backgroundImage: { id: 1, url: 'url' } },
			} )
		).toBe( true );
	} );

	it( 'should return `true` when only url exists', () => {
		expect(
			hasBackgroundImageValue( {
				background: { backgroundImage: { url: 'url' } },
			} )
		).toBe( true );
	} );

	it( 'should return `true` when only id exists', () => {
		expect(
			hasBackgroundImageValue( {
				background: { backgroundImage: { id: 1 } },
			} )
		).toBe( true );
	} );

	it( 'should return `false` when id and url do not exist', () => {
		expect(
			hasBackgroundImageValue( {
				background: { backgroundImage: {} },
			} )
		).toBe( false );
	} );
} );

describe( 'hasBackgroundGradientValue', () => {
	it( 'should return `true` when a gradient string is set', () => {
		expect(
			hasBackgroundGradientValue( {
				background: {
					gradient: 'linear-gradient(135deg, red 0%, blue 100%)',
				},
			} )
		).toBe( true );
	} );

	it( 'should return `true` for a preset slug reference', () => {
		expect(
			hasBackgroundGradientValue( {
				background: { gradient: 'var:preset|gradient|vivid-cyan-blue' },
			} )
		).toBe( true );
	} );

	it( 'should return `false` when gradient is undefined', () => {
		expect( hasBackgroundGradientValue( { background: {} } ) ).toBe(
			false
		);
	} );

	it( 'should return `false` when gradient is an empty string', () => {
		expect(
			hasBackgroundGradientValue( { background: { gradient: '' } } )
		).toBe( false );
	} );

	it( 'should return `false` when background is undefined', () => {
		expect( hasBackgroundGradientValue( {} ) ).toBe( false );
	} );

	it( 'should return `false` when style is undefined', () => {
		expect( hasBackgroundGradientValue( undefined ) ).toBe( false );
	} );
} );

/**
 * Tests for inherited Global Styles values in `BackgroundPanel`.
 *
 * Slot inventory:
 *
 * - Background image: renders `BackgroundImageControl`. Exposes an
 *   accessible reset button only when size/position/repeat settings are
 *   enabled.
 *
 * - Background gradient: renders `ColorPanelDropdown` (re-used from
 *   `color-panel.jsx`). The inner `Dropdown` indicator shows the inherited
 *   gradient at-rest, and the `ColorPanelTab.onChange` interceptor commits
 *   the inherited value when the user clicks the active swatch.
 *
 * Inner sub-controls (size / repeat / attachment / focal point) only need
 * to preserve display-without-commit behaviour.
 */

const baseSettings = {
	background: {
		backgroundImage: true,
		backgroundSize: true,
		gradient: true,
	},
	color: {
		gradients: {
			theme: [
				{
					name: 'Purple',
					slug: 'purple-blue',
					gradient:
						'linear-gradient(135deg, rgb(74, 0, 224) 0%, rgb(142, 45, 226) 100%)',
				},
			],
		},
	},
};

describe( 'BackgroundPanel — duplicate gradient preset slug identity', () => {
	const SHARED_GRADIENT =
		'linear-gradient(135deg, rgb(74, 0, 224) 0%, rgb(142, 45, 226) 100%)';
	const duplicateGradientSettings = {
		background: {
			gradient: true,
		},
		color: {
			gradients: {
				theme: [
					{
						name: 'Dark background',
						slug: 'dup-background',
						gradient: SHARED_GRADIENT,
					},
					{
						name: 'Dark text',
						slug: 'dup-text',
						gradient: SHARED_GRADIENT,
					},
				],
			},
		},
	};

	async function openGradientDropdown( user: UserEvent ) {
		await user.click( screen.getByRole( 'button', { name: /Gradient/ } ) );
		return screen.findAllByRole( 'option' );
	}

	it( 'commits the inherited preset slug when accepting the preselected inherited gradient', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();

		render(
			<BackgroundPanel
				value={ {} }
				inheritedValue={ {
					background: { gradient: 'var:preset|gradient|dup-text' },
				} }
				settings={ duplicateGradientSettings }
				onChange={ onChange }
				panelId="test-panel"
			/>
		);

		const swatches = await openGradientDropdown( user );
		// swatch[1] ('Dark text') is the preselected inherited option;
		// activating it is the "accept inherited value" gesture. The commit
		// must carry the inherited slug, not re-encode the shared gradient
		// string to whichever duplicate appears first.
		await user.click( swatches[ 1 ] );

		const result = onChange.mock.calls[ 0 ][ 0 ];
		expect( result?.background?.gradient ).toBe(
			'var:preset|gradient|dup-text'
		);
	} );

	it( 'marks only the local preset as selected when another preset shares its gradient', async () => {
		const user = userEvent.setup();

		render(
			<BackgroundPanel
				value={ {
					background: { gradient: 'var:preset|gradient|dup-text' },
				} }
				inheritedValue={ {} }
				settings={ duplicateGradientSettings }
				onChange={ vi.fn() }
				panelId="test-panel"
			/>
		);

		// swatch[0] = 'Dark background', swatch[1] = 'Dark text'. Selection
		// must follow the stored slug; matching by gradient string would
		// mark both.
		const swatches = await openGradientDropdown( user );
		expect( swatches[ 1 ] ).toHaveAttribute( 'aria-selected', 'true' );
		expect( swatches[ 0 ] ).toHaveAttribute( 'aria-selected', 'false' );
	} );
} );

describe( 'BackgroundPanel inherited Global Styles values', () => {
	describe( 'Background gradient slot', () => {
		it( 'does not commit on mount when at-rest (display-without-commit)', () => {
			const inheritedValue = {
				background: {
					gradient:
						'linear-gradient(135deg, rgb(74, 0, 224) 0%, rgb(142, 45, 226) 100%)',
				},
			};
			const onChange = vi.fn();

			render(
				<BackgroundPanel
					value={ {} }
					inheritedValue={ inheritedValue }
					settings={ baseSettings }
					onChange={ onChange }
					panelId="test-panel"
				/>
			);

			expect( onChange ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'Background image slot', () => {
		it( 'exposes an accessible reset button for a local image when size/position/repeat settings are enabled', () => {
			const inheritedValue = {
				background: {
					backgroundImage: {
						id: 1,
						url: 'http://example.com/inherited.jpg',
					},
				},
			};
			const value = {
				background: {
					backgroundImage: {
						id: 2,
						url: 'http://example.com/local.jpg',
					},
				},
			};

			render(
				<BackgroundPanel
					value={ value }
					inheritedValue={ inheritedValue }
					settings={ {
						background: {
							backgroundImage: true,
							backgroundSize: true,
						},
					} }
					onChange={ () => {} }
					panelId="test-panel"
				/>
			);

			expect(
				screen.getByRole( 'button', { name: 'Reset' } )
			).toBeInTheDocument();
		} );

		it( 'does not commit on mount when at-rest (display-without-commit)', () => {
			const inheritedValue = {
				background: {
					backgroundImage: {
						id: 1,
						url: 'http://example.com/inherited.jpg',
					},
				},
			};
			const onChange = vi.fn();

			render(
				<BackgroundPanel
					value={ {} }
					inheritedValue={ inheritedValue }
					settings={ baseSettings }
					onChange={ onChange }
					panelId="test-panel"
				/>
			);

			expect( onChange ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'Background image inner sub-controls (display-without-commit only)', () => {
		it( 'does not commit on mount or popover open when at-rest (display-without-commit, sub-controls)', async () => {
			const user = userEvent.setup();

			const inheritedValue = {
				background: {
					backgroundImage: {
						id: 1,
						url: 'http://example.com/inherited.jpg',
					},
					backgroundSize: 'cover',
					backgroundRepeat: 'no-repeat',
					backgroundAttachment: 'fixed',
					backgroundPosition: '25% 75%',
				},
			};
			const value = {
				background: {
					backgroundImage: {
						id: 2,
						url: 'http://example.com/local.jpg',
					},
				},
			};
			const onChange = vi.fn();

			render(
				<BackgroundPanel
					value={ value }
					inheritedValue={ inheritedValue }
					settings={ baseSettings }
					onChange={ onChange }
					panelId="test-panel"
				/>
			);

			expect( onChange ).not.toHaveBeenCalled();

			// Opening the popover renders the inner sub-controls;
			// none of their value-prop reads must result in a
			// commit (display-without-commit invariant).
			const toggle = screen.getByRole( 'button', {
				name: /background size, position and repeat options/i,
			} );
			await user.click( toggle );

			expect( onChange ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'Background image size', () => {
		it.each( [
			[ 'sets only a height', 'auto', 'height', '5', 'auto 5px' ],
			[ 'sets only a width', 'auto', 'width', '5', '5px' ],
			[ 'adds a height', '200px', 'height', '5', '200px 5px' ],
			[ 'keeps the height', '200px 10em', 'width', '5', '5px 10em' ],
			[ 'clears the height', '200px 1em', 'height', '', '200px' ],
			[ 'clears the width', '1px 10em', 'width', '', 'auto 10em' ],
			[ 'clears the only value', '1px', 'width', '', 'auto' ],
			[ 'replaces a function', 'min(10px, 50%)', 'width', '5', '5px' ],
		] )( '%s', async ( _, backgroundSize, field, text, expected ) => {
			const user = userEvent.setup();
			const onChange = vi.fn();

			render(
				<BackgroundPanel
					value={ {
						background: {
							backgroundImage: {
								url: 'http://example.com/a.jpg',
							},
							backgroundSize,
						},
					} }
					settings={ baseSettings }
					onChange={ onChange }
					panelId="test-panel"
				/>
			);
			await user.click(
				screen.getByRole( 'button', {
					name: /background size, position and repeat options/i,
				} )
			);

			const input = screen.getByRole( 'spinbutton', {
				name: `Background image ${ field }`,
			} );
			await user.clear( input );
			if ( text ) {
				await user.type( input, text );
			}

			expect(
				onChange.mock.lastCall?.[ 0 ].background.backgroundSize
			).toBe( expected );
		} );

		it( 'keeps the width when changing the unit of an empty height', async () => {
			const user = userEvent.setup();
			const onChange = vi.fn();

			render(
				<BackgroundPanel
					value={ {
						background: {
							backgroundImage: {
								url: 'http://example.com/a.jpg',
							},
							backgroundSize: '200px',
						},
					} }
					settings={ baseSettings }
					onChange={ onChange }
					panelId="test-panel"
				/>
			);
			await user.click(
				screen.getByRole( 'button', {
					name: /background size, position and repeat options/i,
				} )
			);

			const unitSelects = screen.getAllByRole( 'combobox', {
				name: 'Select unit',
			} );
			await user.selectOptions( unitSelects.at( -1 )!, 'em' );

			expect(
				onChange.mock.lastCall?.[ 0 ].background.backgroundSize
			).toBe( '200px' );
		} );
	} );

	describe( 'shape regression', () => {
		it( 'returns null when no controls are enabled', () => {
			const { container } = render(
				<BackgroundPanel
					value={ {} }
					inheritedValue={ {} }
					settings={ {
						background: {
							backgroundImage: false,
							gradient: false,
						},
					} }
					onChange={ () => {} }
					panelId="test-panel"
				/>
			);
			expect( container ).toBeEmptyDOMElement();
		} );
	} );
} );

describe( 'hasBackgroundColorValue', () => {
	it( 'should return `true` when a background color string is set', () => {
		expect(
			hasBackgroundColorValue( { color: { background: '#ff0000' } } )
		).toBe( true );
	} );

	it( 'should return `true` for a preset slug reference', () => {
		expect(
			hasBackgroundColorValue( {
				color: { background: 'var:preset|color|vivid-red' },
			} )
		).toBe( true );
	} );

	it( 'should return `false` when background color is undefined', () => {
		expect( hasBackgroundColorValue( { color: {} } ) ).toBe( false );
	} );

	it( 'should return `false` when color is undefined', () => {
		expect( hasBackgroundColorValue( {} ) ).toBe( false );
	} );

	it( 'should return `false` when style is undefined', () => {
		expect( hasBackgroundColorValue( undefined ) ).toBe( false );
	} );
} );

describe( 'hasLegacyColorGradientValue', () => {
	it( 'should return `true` when a legacy color.gradient string is set', () => {
		expect(
			hasLegacyColorGradientValue( {
				color: { gradient: 'linear-gradient(135deg, red, blue)' },
			} )
		).toBe( true );
	} );

	it( 'should return `false` when color.gradient is undefined', () => {
		expect( hasLegacyColorGradientValue( { color: {} } ) ).toBe( false );
	} );

	it( 'should return `false` when style is undefined', () => {
		expect( hasLegacyColorGradientValue( undefined ) ).toBe( false );
	} );

	it( 'should not be confused by background.gradient', () => {
		expect(
			hasLegacyColorGradientValue( {
				background: { gradient: 'linear-gradient(red, blue)' },
			} )
		).toBe( false );
	} );
} );

describe( 'BackgroundPanel background clip', () => {
	const withClipSetting = ( backgroundClip?: boolean | string[] ) => ( {
		...baseSettings,
		background: { ...baseSettings.background, backgroundClip },
	} );

	const renderPanel = ( settings: StyleSettings ) =>
		render(
			<BackgroundPanel
				value={ {} }
				settings={ settings }
				onChange={ () => {} }
				defaultControls={ { backgroundClip: true } }
				panelId="test-panel"
			/>
		);

	it.each( [
		[ 'hides', 'not set', undefined, false ],
		[ 'hides', 'false', false, false ],
		[ 'shows', 'true', true, true ],
		[ 'hides', 'only text', [ 'text' ], false ],
		[ 'hides', 'unrecognised', [ 'padding_box' ], false ],
		[ 'shows', 'a box value', [ 'border-box', 'text' ], true ],
	] )(
		'%s the clip control when the setting is %s',
		async ( _action, _label, backgroundClip, isShown ) => {
			renderPanel( withClipSetting( backgroundClip ) );

			await waitFor( () =>
				expect(
					screen.queryByRole( 'combobox', { name: /clip/i } ) !== null
				).toBe( isShown )
			);
		}
	);
} );

describe( 'BackgroundPanel text gradient ownership', () => {
	const TEXT_GRADIENT = 'var:preset|gradient|purple-blue';
	const colorSettings = {
		...baseSettings,
		color: {
			...baseSettings.color,
			background: true,
			palette: {
				theme: [ { name: 'Black', slug: 'black', color: '#000000' } ],
			},
		},
	};
	// Includes a value this panel owns, so Reset all has something to clear.
	const mixedValue = {
		background: {
			gradient: TEXT_GRADIENT,
			backgroundClip: 'text',
			backgroundImage: { url: 'https://example.com/image.jpg' },
		},
	};

	const resetAll = async ( user: UserEvent ) => {
		await user.click(
			screen.getByRole( 'button', { name: 'Background options' } )
		);
		await user.click(
			screen.getByRole( 'menuitem', { name: /reset all/i } )
		);
	};

	it( 'does not count a text gradient as the panel gradient value', () => {
		render(
			<BackgroundPanel
				value={ {
					background: {
						gradient: TEXT_GRADIENT,
						backgroundClip: 'text',
					},
				} }
				settings={ baseSettings }
				onChange={ () => {} }
				panelId="test-panel"
			/>
		);

		// No value of its own means no reset control.
		expect(
			screen.queryByRole( 'button', { name: /^reset$/i } )
		).not.toBeInTheDocument();
	} );

	it( 'does not mark the text gradient as selected in the gradient picker', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		render(
			<BackgroundPanel
				value={ {
					background: {
						gradient: TEXT_GRADIENT,
						backgroundClip: 'text',
					},
				} }
				settings={ baseSettings }
				onChange={ onChange }
				defaultControls={ { gradient: true } }
				panelId="test-panel"
			/>
		);

		await user.click( screen.getByRole( 'button', { name: 'Gradient' } ) );

		// Clicking a selected swatch clears it, leaving the clip with nothing to paint.
		expect(
			screen.getByRole( 'option', { name: /purple/i } )
		).toHaveAttribute( 'aria-selected', 'false' );
	} );

	it( 'says the background clips to the text, leaving every control usable', () => {
		const { container } = render(
			<BackgroundPanel
				value={ {
					background: {
						gradient: TEXT_GRADIENT,
						backgroundClip: 'text',
					},
				} }
				settings={ colorSettings }
				onChange={ () => {} }
				panelId="test-panel"
			/>
		);

		expect( clipsToTextNotice( container ) ).toBeInTheDocument();
		expect(
			screen.getByRole( 'button', { name: 'Color' } )
		).not.toHaveAttribute( 'aria-disabled', 'true' );
		expect(
			screen.getByRole( 'button', { name: 'Gradient' } )
		).not.toHaveAttribute( 'aria-disabled', 'true' );
		expect(
			screen.getByRole( 'button', {
				name: /No background image selected/,
			} )
		).not.toHaveAttribute( 'aria-disabled', 'true' );
	} );

	it( 'says the background clips to the text for an inherited text gradient', () => {
		const { container } = render(
			<BackgroundPanel
				value={ {} }
				inheritedValue={ {
					background: {
						gradient: TEXT_GRADIENT,
						backgroundClip: 'text',
					},
				} }
				settings={ baseSettings }
				onChange={ () => {} }
				panelId="test-panel"
			/>
		);

		expect( clipsToTextNotice( container ) ).toBeInTheDocument();
	} );

	it( 'says nothing while no text gradient clips the background', () => {
		const { container } = render(
			<BackgroundPanel
				value={ { background: { gradient: TEXT_GRADIENT } } }
				settings={ colorSettings }
				onChange={ () => {} }
				panelId="test-panel"
			/>
		);

		expect( clipsToTextNotice( container ) ).not.toBeInTheDocument();
	} );

	it( 'hands a gradient built here to the Typography panel once clipped to the text', async () => {
		const user = userEvent.setup();
		const clipSettings = {
			...colorSettings,
			background: { ...colorSettings.background, backgroundClip: true },
		};
		let current: PanelStyle = {};
		const onChange = ( next: PanelStyle ) => {
			current = next;
		};
		const panel = ( value: PanelStyle ) => (
			<BackgroundPanel
				value={ value }
				settings={ clipSettings }
				onChange={ onChange }
				panelId="test-panel"
			/>
		);
		const { container, rerender } = render( panel( current ) );

		const enable = async ( name: RegExp ) => {
			await user.click(
				screen.getByRole( 'button', { name: 'Background options' } )
			);
			await user.click(
				screen.getByRole( 'menuitemcheckbox', { name } )
			);
			await user.keyboard( '{Escape}' );
		};
		await enable( /gradient/i );
		await enable( /clip/i );
		await user.click( screen.getByRole( 'button', { name: 'Gradient' } ) );
		await user.click( screen.getByRole( 'option', { name: /purple/i } ) );
		await user.keyboard( '{Escape}' );
		// Picking a gradient sets the background.
		expect( current.background!.gradient ).toBeTruthy();

		// The select needs real layout to open, so apply its value directly.
		rerender(
			panel( {
				...current,
				background: { ...current.background, backgroundClip: 'text' },
			} )
		);

		expect( clipsToTextNotice( container ) ).toBeInTheDocument();
		// The clip control stays so the block can return to a box value.
		expect(
			screen.getByRole( 'combobox', { name: /clip/i } )
		).toBeInTheDocument();
	} );

	it( 'preserves a text gradient through Reset all while the clip control is hidden', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		render(
			<BackgroundPanel
				value={ mixedValue }
				settings={ baseSettings }
				onChange={ onChange }
				panelId="test-panel"
			/>
		);

		await resetAll( user );

		// Reset all calls `onChange`.
		const result = onChange.mock.calls.at( -1 )![ 0 ];
		expect( result.background.gradient ).toBe( TEXT_GRADIENT );
		expect( result.background.backgroundClip ).toBe( 'text' );
		expect( result.background.backgroundImage ).toBeUndefined();
	} );

	it( 'clears the image properties but keeps the gradient and clip when resetting the image control', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		render(
			<BackgroundPanel
				value={ {
					background: {
						...mixedValue.background,
						backgroundPosition: '50% 50%',
						backgroundSize: 'contain',
					},
				} }
				settings={ {
					...baseSettings,
					background: {
						...baseSettings.background,
						backgroundClip: true,
					},
				} }
				onChange={ onChange }
				panelId="test-panel"
			/>
		);

		await user.click( screen.getByRole( 'button', { name: 'Reset' } ) );

		const result = onChange.mock.calls.at( -1 )![ 0 ];
		expect( result.background ).toEqual( {
			gradient: TEXT_GRADIENT,
			backgroundClip: 'text',
		} );
	} );

	it( 'clears the image properties but keeps the gradient and clip when deselecting Image from the options menu', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		render(
			<BackgroundPanel
				value={ {
					background: {
						...mixedValue.background,
						backgroundPosition: '50% 50%',
						backgroundSize: 'contain',
					},
				} }
				settings={ {
					...baseSettings,
					background: {
						...baseSettings.background,
						backgroundClip: true,
					},
				} }
				defaultControls={ { backgroundClip: true } }
				onChange={ onChange }
				panelId="test-panel"
			/>
		);

		await user.click(
			screen.getByRole( 'button', { name: 'Background options' } )
		);
		await user.click(
			screen.getByRole( 'menuitemcheckbox', {
				name: 'Image, hide and reset',
			} )
		);

		const result = onChange.mock.calls.at( -1 )![ 0 ];
		expect( result.background ).toEqual( {
			gradient: TEXT_GRADIENT,
			backgroundClip: 'text',
		} );
	} );

	it( 'clears a text gradient through Reset all once the clip control is shown', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		render(
			<BackgroundPanel
				value={ mixedValue }
				settings={ {
					...baseSettings,
					background: {
						...baseSettings.background,
						backgroundClip: true,
					},
				} }
				onChange={ onChange }
				panelId="test-panel"
			/>
		);

		await resetAll( user );

		// Reset all calls `onChange`.
		const result = onChange.mock.calls.at( -1 )![ 0 ];
		expect( result.background.gradient ).toBeUndefined();
		expect( result.background.backgroundClip ).toBeUndefined();
	} );
} );

describe( 'BackgroundPanel clip control ownership', () => {
	const clipSettings = {
		...baseSettings,
		background: { ...baseSettings.background, backgroundClip: true },
	};

	it( 'does not surface the clip control for a text gradient set elsewhere', () => {
		render(
			<BackgroundPanel
				value={ {
					background: {
						gradient: 'var:preset|gradient|purple-blue',
						backgroundClip: 'text',
					},
				} }
				settings={ clipSettings }
				onChange={ () => {} }
				panelId="test-panel"
			/>
		);

		expect(
			screen.queryByRole( 'combobox', { name: /clip/i } )
		).not.toBeInTheDocument();
	} );

	it( 'surfaces the clip control for a box value set here', async () => {
		render(
			<BackgroundPanel
				value={ { background: { backgroundClip: 'content-box' } } }
				settings={ clipSettings }
				onChange={ () => {} }
				panelId="test-panel"
			/>
		);

		expect(
			await screen.findByRole( 'combobox', { name: /clip/i } )
		).toBeInTheDocument();
	} );
} );

describe( 'BackgroundPanel at a non-default viewport', () => {
	const TEXT_GRADIENT = 'var:preset|gradient|purple-blue';
	const colorSettings = {
		...baseSettings,
		color: {
			...baseSettings.color,
			background: true,
			palette: {
				theme: [ { name: 'Black', slug: 'black', color: '#000000' } ],
			},
		},
	};
	// The Default state's styles. Its clip applies at every width.
	const baseValue = {
		background: {
			gradient: TEXT_GRADIENT,
			backgroundClip: 'text',
		},
	};

	it( 'names the Default state while its clip governs this breakpoint', () => {
		const { container } = render(
			<BackgroundPanel
				value={ {} }
				baseValue={ baseValue }
				settings={ colorSettings }
				onChange={ () => {} }
				panelId="test-panel"
			/>
		);

		expect( clipsToTextNotice( container ) ).toHaveTextContent(
			/set in the Default state/
		);
	} );

	it( 'says nothing when the breakpoint overrides the clip', () => {
		const { container } = render(
			<BackgroundPanel
				value={ { background: { backgroundClip: 'border-box' } } }
				baseValue={ baseValue }
				settings={ colorSettings }
				onChange={ () => {} }
				panelId="test-panel"
			/>
		);

		expect( clipsToTextNotice( container ) ).not.toBeInTheDocument();
	} );

	it( "offers the clip control, showing the Default state's value", async () => {
		render(
			<BackgroundPanel
				value={ {} }
				baseValue={ baseValue }
				settings={ {
					...colorSettings,
					background: {
						...colorSettings.background,
						backgroundClip: true,
					},
				} }
				defaultControls={ { backgroundClip: true } }
				onChange={ () => {} }
				panelId="test-panel"
			/>
		);

		expect(
			await screen.findByRole( 'combobox', { name: /clip/i } )
		).toHaveTextContent( 'Text' );
	} );

	it( "says nothing when the default viewport doesn't clip to text", () => {
		const { container } = render(
			<BackgroundPanel
				value={ {} }
				baseValue={ {
					background: { gradient: TEXT_GRADIENT },
				} }
				settings={ colorSettings }
				onChange={ () => {} }
				panelId="test-panel"
			/>
		);

		expect( clipsToTextNotice( container ) ).not.toBeInTheDocument();
	} );
} );
