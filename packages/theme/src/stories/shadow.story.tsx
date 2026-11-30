import type { Meta, StoryObj } from '@storybook/react-vite';
import type { CSSProperties, ReactNode } from 'react';
import { useId, useState } from '@wordpress/element';
import { ThemeProvider } from '../theme-provider';
import { buildBgRamp, DEFAULT_SEED_COLORS } from '../color-ramps';
import { getShadowScale } from '../shadow';

const SURFACE_STROKE = 'var(--wpds-color-stroke-surface-neutral)';

/**
 * Each level with example components, and whether those components draw a
 * surface stroke. A control's own border, like a switch thumb's, isn't part
 * of elevation, so it isn't shown.
 */
const LEVELS: { token: string; usage: string; stroke?: boolean }[] = [
	{ token: '--wpds-shadow-xs', usage: 'Content frame, switch thumb' },
	{ token: '--wpds-shadow-sm', usage: 'Tooltip' },
	{ token: '--wpds-shadow-md', usage: 'Popover, menu', stroke: true },
	{ token: '--wpds-shadow-lg', usage: 'Dialog, drawer', stroke: true },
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
				const hasStroke = {
					'as used': stroke,
					none: false,
					all: true,
				}[ strokes ];
				return (
					<div
						key={ token }
						style={ {
							...text,
							backgroundColor:
								'var(--wpds-color-background-surface-neutral-strong)',
							borderRadius: 'var(--wpds-border-radius-md)',
							border: hasStroke
								? `var(--wpds-border-width-xs) solid ${ SURFACE_STROKE }`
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
				'Which cards get a surface stroke. "as used" matches the components: popovers, menus, dialogs and drawers have one, and hide it when they show a backdrop.',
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
 * opacity is scaled for the `ThemeProvider`'s neutral surface color, so the
 * shadow darkens that color by about the same perceived amount as it darkens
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
