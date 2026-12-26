import clsx from 'clsx';
import type { CSSProperties, ForwardedRef } from 'react';
import { useInstanceId, useIsomorphicLayoutEffect } from '@wordpress/compose';
import { forwardRef, useContext } from '@wordpress/element';
import { Icon, check } from '@wordpress/icons';
import { CircularOptionPickerContext } from './circular-option-picker-context';
import Button from '../button';
import { Composite } from '../composite';
import type { OptionProps } from './types';

function UnforwardedOptionAsButton(
	props: {
		id?: string;
		className?: string;
		isPressed?: boolean;
		label?: string;
	},
	forwardedRef: ForwardedRef< any >
) {
	const { isPressed, label, ...additionalProps } = props;
	return (
		<Button
			__next40pxDefaultSize
			{ ...additionalProps }
			aria-pressed={ isPressed }
			ref={ forwardedRef }
			label={ label }
		/>
	);
}

const OptionAsButton = forwardRef( UnforwardedOptionAsButton );

function UnforwardedOptionAsOption(
	props: {
		id: string;
		className?: string;
		isSelected?: boolean;
		label?: string;
	},
	forwardedRef: ForwardedRef< any >
) {
	const { id, isSelected, label, ...additionalProps } = props;

	const { setActiveId, activeId } = useContext( CircularOptionPickerContext );

	// Make the selected option the initial active item. A layout effect runs
	// before `Composite` falls back to its first item.
	useIsomorphicLayoutEffect( () => {
		if ( isSelected && ! activeId ) {
			setActiveId?.( id );
		}
	}, [ isSelected, setActiveId, activeId, id ] );

	return (
		<Composite.Item
			render={
				<Button
					__next40pxDefaultSize
					{ ...additionalProps }
					role="option"
					aria-selected={ !! isSelected }
					ref={ forwardedRef }
					label={ label }
				/>
			}
			id={ id }
		/>
	);
}

const OptionAsOption = forwardRef( UnforwardedOptionAsOption );

export function Option( {
	className,
	isSelected,
	selectedIconProps = {},
	tooltipText,
	...additionalProps
}: OptionProps ) {
	// Preserve the historical toggle-button fallback when this public
	// subcomponent is rendered without a parent picker.
	const { baseId, presentation = 'toggle-buttons' } = useContext(
		CircularOptionPickerContext
	);
	const id = useInstanceId(
		Option,
		baseId || 'components-circular-option-picker__option'
	);

	const { style } = additionalProps;
	const commonProps = {
		id,
		className: 'components-circular-option-picker__option',
		...additionalProps,
		// Forced colors make the pressed Button override the option's inline
		// colors with `!important`. Expose them as custom properties so the
		// stylesheet can keep showing the swatch while it's selected.
		style: {
			...style,
			'--_wp-components-circular-option-picker-option-color':
				style?.color,
			'--_wp-components-circular-option-picker-option-background':
				style?.background ?? style?.backgroundColor,
		} as CSSProperties,
	};

	const optionControl =
		presentation === 'listbox' ? (
			<OptionAsOption
				{ ...commonProps }
				label={ tooltipText }
				isSelected={ isSelected }
			/>
		) : (
			<OptionAsButton
				{ ...commonProps }
				label={ tooltipText }
				isPressed={
					presentation === 'toggle-buttons'
						? !! isSelected
						: undefined
				}
			/>
		);

	return (
		<div
			className={ clsx(
				className,
				'components-circular-option-picker__option-wrapper'
			) }
		>
			{ optionControl }
			{ presentation !== 'command-buttons' && isSelected && (
				<Icon icon={ check } { ...selectedIconProps } />
			) }
		</div>
	);
}
