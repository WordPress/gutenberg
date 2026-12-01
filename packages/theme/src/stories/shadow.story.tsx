import type { Meta, StoryObj } from '@storybook/react-vite';
import type { CSSProperties, ReactNode } from 'react';
import { useId, useState } from '@wordpress/element';
import { ThemeProvider } from '../theme-provider';
import { buildBgRamp, DEFAULT_SEED_COLORS } from '../color-ramps';
import { getShadowScale } from '../shadow';

/**
 * Each level with example components.
 */
const LEVELS: { token: string; usage: string }[] = [
	{ token: '--wpds-shadow-outer-xs', usage: 'Content frame, switch thumb' },
	{ token: '--wpds-shadow-outer-sm', usage: 'Tooltip' },
	{ token: '--wpds-shadow-outer-md', usage: 'Popover, menu' },
	{ token: '--wpds-shadow-outer-lg', usage: 'Dialog, drawer' },
];

const text: CSSProperties = {
	color: 'var(--wpds-color-foreground-content-neutral)',
	fontFamily: 'var(--wpds-typography-font-family-body)',
	fontSize: 'var(--wpds-typography-font-size-sm)',
};

const weakText: CSSProperties = {
	...text,
	color: 'var(--wpds-color-foreground-content-neutral-weak)',
};

const Levels = ( { title }: { title: ReactNode } ) => (
	<div
		style={ {
			backgroundColor: 'var(--wpds-color-background-surface-neutral)',
			padding: '2rem',
			display: 'flex',
			flexDirection: 'column',
			gap: '1rem',
		} }
	>
		<h3 style={ { ...text, margin: 0 } }>{ title }</h3>
		<div
			style={ {
				display: 'grid',
				gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
				gap: '2rem',
			} }
		>
			{ LEVELS.map( ( { token, usage } ) => (
				<div
					key={ token }
					style={ {
						...text,
						backgroundColor:
							'var(--wpds-color-background-surface-neutral-strong)',
						borderRadius: 'var(--wpds-border-radius-md)',
						boxShadow: `var(${ token })`,
						padding: '1rem',
						minHeight: 72,
						display: 'flex',
						flexDirection: 'column',
						gap: '0.25rem',
					} }
				>
					<code>{ token }</code>
					<span style={ weakText }>{ usage }</span>
				</div>
			) ) }
		</div>
	</div>
);

/**
 * The provider scales the shadows for its neutral surface color, which the
 * background ramp can move away from the seed.
 *
 * @param background Background seed.
 */
const describeSeed = ( background: string ) => {
	const surface = buildBgRamp( background ).ramp.surface2;
	return `${ background } · surface ${ surface } · shadow scale ×${ getShadowScale(
		surface
	) }`;
};

const meta: Meta = {
	title: 'Design System/Theme/Shadow',
};
export default meta;

const WithBackgroundPicker = () => {
	const [ background, setBackground ] = useState(
		DEFAULT_SEED_COLORS.background
	);
	const id = useId();

	return (
		<>
			<div
				style={ {
					display: 'flex',
					alignItems: 'center',
					gap: '0.5rem',
					marginBottom: '1rem',
				} }
			>
				{ /* A native picker only returns opaque hex colors, which every seed accepts. */ }
				<input
					type="color"
					id={ id }
					value={ background }
					onChange={ ( event ) =>
						setBackground( event.target.value )
					}
				/>
				<label htmlFor={ id } style={ text }>
					Background seed
				</label>
			</div>
			<ThemeProvider color={ { background } }>
				<Levels title={ describeSeed( background ) } />
			</ThemeProvider>
		</>
	);
};

/**
 * The `--wpds-shadow-outer-*` tokens are four black layers per level. Their
 * opacity is scaled for the `ThemeProvider`'s neutral surface color, so the
 * shadow darkens that color by about the same perceived amount as it darkens
 * white, up to a cap. Near black, the shadow shows less.
 */
export const Default: StoryObj = {
	render: () => <WithBackgroundPicker />,
};

const SWEEP = [
	'#ffffff',
	'#f0f0f0',
	'#d0d0d0',
	'#777777',
	'#3a3a3a',
	'#1e1e1e',
	'#000000',
];

/**
 * The same levels across a range of background seeds, from white to black.
 */
export const BackgroundSweep: StoryObj = {
	render: () => (
		<>
			{ SWEEP.map( ( background ) => (
				<ThemeProvider key={ background } color={ { background } }>
					<Levels title={ describeSeed( background ) } />
				</ThemeProvider>
			) ) }
		</>
	),
};

/**
 * Layers of a typical stack, from the bottom up: a dialog over a content
 * frame, with a menu, a submenu and a tooltip open above it.
 */
const STACK: { token: string; label: string; position: CSSProperties }[] = [
	{
		token: '--wpds-shadow-outer-xs',
		label: 'Content frame',
		position: { top: 0, left: 0, width: 400, height: 280 },
	},
	{
		token: '--wpds-shadow-outer-lg',
		label: 'Dialog',
		position: { top: 48, left: 64, width: 320, height: 200 },
	},
	{
		token: '--wpds-shadow-outer-md',
		label: 'Menu',
		position: { top: 120, left: 264, width: 176, height: 128 },
	},
	{
		token: '--wpds-shadow-outer-md',
		label: 'Submenu',
		position: { top: 168, left: 412, width: 160, height: 104 },
	},
	{
		token: '--wpds-shadow-outer-sm',
		label: 'Tooltip',
		position: { top: 248, left: 448, width: 112, height: 40 },
	},
];

const StackedOverlays = ( { background }: { background: string } ) => (
	<ThemeProvider color={ { background } }>
		<div
			style={ {
				backgroundColor: 'var(--wpds-color-background-surface-neutral)',
				padding: '2rem',
				display: 'flex',
				flexDirection: 'column',
				gap: '1rem',
			} }
		>
			<h3 style={ { ...text, margin: 0 } }>
				{ describeSeed( background ) }
			</h3>
			<div style={ { position: 'relative', width: 600, height: 300 } }>
				{ STACK.map( ( { token, label, position } ) => (
					<div
						key={ label }
						style={ {
							...text,
							...position,
							position: 'absolute',
							boxSizing: 'border-box',
							backgroundColor:
								'var(--wpds-color-background-surface-neutral-strong)',
							borderRadius: 'var(--wpds-border-radius-md)',
							boxShadow: `var(${ token })`,
							padding: '0.5rem 0.75rem',
							display: 'flex',
							flexDirection: 'column',
							gap: '0.25rem',
						} }
					>
						<span>{ label }</span>
						<code style={ weakText }>{ token }</code>
					</div>
				) ) }
			</div>
		</div>
	</ThemeProvider>
);

/**
 * Overlapping surfaces on a light background. Every layer uses the same
 * background color, so only the shadows separate them.
 */
export const StackedOverlaysLight: StoryObj = {
	name: 'Stacked Overlays: Light',
	render: () => (
		<StackedOverlays background={ DEFAULT_SEED_COLORS.background } />
	),
};

/**
 * The same stack on a very dark background, where the shadows reach the
 * strength cap.
 */
export const StackedOverlaysDark: StoryObj = {
	name: 'Stacked Overlays: Dark',
	render: () => <StackedOverlays background="#1e1e1e" />,
};
