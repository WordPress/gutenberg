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
	{ token: '--wpds-shadow-outer-xs', usage: 'Content frame, widget tile' },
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
 * Each `--wpds-shadow-outer-*` token is the edge of the surface, a 1px ring
 * and a contact shadow (`--wpds-shadow-edge`), followed by four soft black
 * layers (`--wpds-shadow-soft-*`). Their opacity is
 * scaled for the `ThemeProvider`'s neutral surface color, so the shadow darkens
 * that color by about the same perceived amount as it darkens white, up to a
 * cap. On dark colors, the ring turns white.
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
 * A content frame with a menu and a submenu open over it.
 */
const STACK: { token: string; lines: number; position: CSSProperties }[] = [
	{
		token: '--wpds-shadow-outer-xs',
		lines: 6,
		position: { top: 0, left: 0, width: 400, height: 280 },
	},
	{
		token: '--wpds-shadow-outer-md',
		lines: 4,
		position: { top: 64, left: 248, width: 176, height: 136 },
	},
	{
		token: '--wpds-shadow-outer-md',
		lines: 3,
		position: { top: 112, left: 408, width: 160, height: 108 },
	},
];

/**
 * Placeholder lines that stand in for a surface's content.
 *
 * @param props       Component props.
 * @param props.count Number of lines.
 */
const Placeholder = ( { count }: { count: number } ) => (
	<>
		{ Array.from( { length: count }, ( _, index ) => (
			<div
				key={ index }
				style={ {
					height: 8,
					width: `${ 90 - ( ( index * 23 ) % 40 ) }%`,
					borderRadius: 4,
					backgroundColor: 'var(--wpds-color-stroke-surface-neutral)',
				} }
			/>
		) ) }
	</>
);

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
				{ STACK.map( ( { token, lines, position }, index ) => (
					<div
						key={ index }
						style={ {
							...position,
							position: 'absolute',
							boxSizing: 'border-box',
							backgroundColor:
								'var(--wpds-color-background-surface-neutral-strong)',
							borderRadius: 'var(--wpds-border-radius-md)',
							boxShadow: `var(${ token })`,
							padding: '1rem',
							display: 'flex',
							flexDirection: 'column',
							gap: '0.75rem',
						} }
					>
						<Placeholder count={ lines } />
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
