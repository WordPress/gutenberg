import type { Meta, StoryObj } from '@storybook/react-vite';
import type { CSSProperties, ReactNode } from 'react';
import { useId, useState } from '@wordpress/element';
import { ThemeProvider } from '../theme-provider';
import { buildBgRamp, DEFAULT_SEED_COLORS } from '../color-ramps';
import { getShadowScale } from '../shadow';

const SURFACE_STROKE = 'var(--wpds-color-stroke-surface-neutral)';

/**
 * Each level with an example component, and the stroke color that component
 * draws around its surface, if any.
 */
const LEVELS: { token: string; usage: string; stroke?: string }[] = [
	{
		token: '--wpds-shadow-xs',
		usage: 'Switch thumb',
		stroke: 'var(--wpds-color-stroke-interactive-neutral)',
	},
	{ token: '--wpds-shadow-sm', usage: 'Tooltip' },
	{
		token: '--wpds-shadow-md',
		usage: 'Popover, menu',
		stroke: SURFACE_STROKE,
	},
	{
		token: '--wpds-shadow-lg',
		usage: 'Dialog, drawer (no backdrop)',
		stroke: SURFACE_STROKE,
	},
];

type Strokes = 'as used' | 'none' | 'all';

type Args = { strokes: Strokes };

const text: CSSProperties = {
	color: 'var(--wpds-color-foreground-content-neutral)',
	fontFamily: 'var(--wpds-typography-font-family-body)',
	fontSize: 'var(--wpds-typography-font-size-sm)',
};

const weakText: CSSProperties = {
	...text,
	color: 'var(--wpds-color-foreground-content-neutral-weak)',
};

const Levels = ( {
	title,
	strokes,
}: {
	title: ReactNode;
	strokes: Strokes;
} ) => (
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
			{ LEVELS.map( ( { token, usage, stroke } ) => {
				const strokeColor = {
					'as used': stroke,
					none: undefined,
					all: stroke ?? SURFACE_STROKE,
				}[ strokes ];
				return (
					<div
						key={ token }
						style={ {
							...text,
							backgroundColor:
								'var(--wpds-color-background-surface-neutral-strong)',
							borderRadius: 'var(--wpds-border-radius-md)',
							border: strokeColor
								? `var(--wpds-border-width-xs) solid ${ strokeColor }`
								: undefined,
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
				);
			} ) }
		</div>
	</div>
);

/**
 * The provider scales the shadows for the neutral surface it paints, which
 * the background ramp can move away from the seed.
 *
 * @param background Background seed.
 */
const describeSeed = ( background: string ) => {
	const surface = buildBgRamp( background ).ramp.surface2;
	return `${ background } · surface ${ surface } · shadow scale ×${ getShadowScale(
		surface
	) }`;
};

const meta: Meta< Args > = {
	title: 'Design System/Theme/Shadow',
	args: {
		strokes: 'as used',
	},
	argTypes: {
		strokes: {
			control: 'inline-radio',
			options: [ 'as used', 'none', 'all' ],
			description:
				'Which cards get a stroke. "as used" matches the components: every level but the tooltip has one, and dialogs and drawers hide it when they show a backdrop.',
		},
	},
	parameters: {
		controls: { expanded: true },
	},
};
export default meta;

const WithBackgroundPicker = ( { strokes }: Args ) => {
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
				<Levels
					title={ describeSeed( background ) }
					strokes={ strokes }
				/>
			</ThemeProvider>
		</>
	);
};

/**
 * The `--wpds-shadow-*` tokens are four black layers per level. Their
 * opacity is scaled for the surface that the `ThemeProvider` background seed
 * paints, so the shadow darkens it by about the same perceived amount as on
 * white, up to a cap. Near black, the stroke separates the surface instead.
 */
export const Default: StoryObj< Args > = {
	render: ( args ) => <WithBackgroundPicker { ...args } />,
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
export const BackgroundSweep: StoryObj< Args > = {
	render: ( { strokes } ) => (
		<>
			{ SWEEP.map( ( background ) => (
				<ThemeProvider key={ background } color={ { background } }>
					<Levels
						title={ describeSeed( background ) }
						strokes={ strokes }
					/>
				</ThemeProvider>
			) ) }
		</>
	),
};
