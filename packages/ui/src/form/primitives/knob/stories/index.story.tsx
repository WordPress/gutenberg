import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from '@wordpress/element';
import { Stack } from '../../../../stack';
import { InputControl } from '../../../input-control';
import { SelectControl } from '../../../select-control';
import { InputLayout } from '../../input-layout';
import { Knob } from '../index';

const meta: Meta< typeof Knob > = {
	title: 'Components/@wordpress-ui/Form/Primitives/Knob',
	id: 'design-system-components-form-primitives-knob',
	component: Knob,
	argTypes: {
		onValueChange: { action: 'onValueChange' },
		value: { control: false },
		defaultValue: { control: false },
	},
	parameters: {
		componentStatus: {
			status: 'use-with-caution',
			whereUsed: 'global',
			notes: 'Pointer-only by design: always pair it with an input that edits the same value (see the usage guidelines). Before it becomes recommended, it needs use in real controls, such as gradient angles and block rotation, and a decision on a compact size and on ranges that count turns.',
		},
	},
};
export default meta;

type Story = StoryObj< typeof Knob >;

/**
 * The labeled number field owns the value and gives keyboard and screen reader
 * access. The dial sits beside it and is hidden from assistive technology.
 * Clear the field to see the hollow dot of an unset angle.
 */
export const WithNumberInput: Story = {
	render: function GradientAngle( { onValueChange, ...args } ) {
		const [ angle, setAngle ] = useState< number | null >( 135 );
		// Keep what the user types until the field loses focus.
		const [ draft, setDraft ] = useState< string >();
		return (
			<Stack direction="row" gap="sm" align="flex-end">
				<InputControl
					label="Angle"
					type="number"
					suffix={ <InputLayout.Slot>°</InputLayout.Slot> }
					disabled={ args.disabled }
					value={ draft ?? angle ?? '' }
					onChange={ ( { currentTarget } ) => {
						setDraft( currentTarget.value );
						if ( currentTarget.validity.valid ) {
							setAngle(
								currentTarget.value === ''
									? null
									: currentTarget.valueAsNumber
							);
						}
					} }
					onBlur={ () => setDraft( undefined ) }
				/>
				<Knob
					{ ...args }
					value={ angle }
					onValueChange={ ( next ) => {
						setAngle( next );
						onValueChange?.( next );
					} }
				/>
			</Stack>
		);
	},
};

export const Disabled: Story = {
	...WithNumberInput,
	args: { disabled: true },
};

const UNITS = [
	{ value: 'deg', label: 'deg', perTurn: 360, step: 1 },
	{ value: 'grad', label: 'grad', perTurn: 400, step: 1 },
	{ value: 'rad', label: 'rad', perTurn: 2 * Math.PI, step: 0.01 },
	{ value: 'turn', label: 'turn', perTurn: 1, step: 0.01 },
];

/**
 * The dial works in degrees. The consumer converts to and from the unit the
 * field shows, and keeps the angle in degrees so that switching units does
 * not round it. Each unit has its own `step`, so the arrow keys move the
 * angle by a visible amount.
 */
export const WithUnits: Story = {
	parameters: { controls: { disable: true } },
	render: function AngleWithUnits() {
		const [ unit, setUnit ] = useState( UNITS[ 0 ] );
		const [ degrees, setDegrees ] = useState( 90 );
		const [ draft, setDraft ] = useState< string >();
		const shown = Number(
			( ( degrees * unit.perTurn ) / 360 ).toFixed( 2 )
		);
		return (
			<Stack direction="row" gap="sm" align="flex-end">
				<InputControl
					label="Rotation"
					type="number"
					step={ unit.step }
					value={ draft ?? shown }
					onChange={ ( { currentTarget } ) => {
						setDraft( currentTarget.value );
						if ( currentTarget.value !== '' ) {
							setDegrees(
								( currentTarget.valueAsNumber * 360 ) /
									unit.perTurn
							);
						}
					} }
					onBlur={ () => setDraft( undefined ) }
				/>
				<SelectControl
					label="Unit"
					items={ UNITS }
					value={ unit }
					onValueChange={ ( next ) =>
						setUnit(
							UNITS.find(
								( item ) => item.value === next?.value
							) ?? unit
						)
					}
				/>
				<Knob
					value={ degrees }
					onValueChange={ ( next ) => {
						if ( next !== null ) {
							setDegrees( next );
						}
					} }
				/>
			</Stack>
		);
	},
};
