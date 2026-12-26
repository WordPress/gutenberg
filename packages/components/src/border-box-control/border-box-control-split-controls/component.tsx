import { __, isRTL } from '@wordpress/i18n';
import { useMemo, useState } from '@wordpress/element';
import { useMergeRefs } from '@wordpress/compose';
import BorderBoxControlVisualizer from '../border-box-control-visualizer';
import { BorderControl } from '../../border-control';
import { Grid } from '../../grid';
import type { WordPressComponentProps } from '../../context';
import { contextConnect } from '../../context';
import { useBorderBoxControlSplitControls } from './hook';
import type { BorderControlProps } from '../../border-control/types';
import type { SplitControlsProps } from '../types';

const BorderBoxControlSplitControls = (
	props: WordPressComponentProps< SplitControlsProps, 'div' >,
	forwardedRef: React.ForwardedRef< any >
) => {
	const {
		centeredClassName,
		colors,
		disableCustomColors,
		disableCustomWidth,
		enableAlpha,
		enableStyle,
		onChange,
		popoverPlacement,
		popoverOffset,
		rightAlignedClassName,
		value,
		widthPresets,
		__experimentalIsRenderedInSidebar,
		...otherProps
	} = useBorderBoxControlSplitControls( props );

	// Use internal state instead of a ref to make sure that the component
	// re-renders when the popover's anchor updates.
	const [ popoverAnchor, setPopoverAnchor ] = useState< Element | null >(
		null
	);

	// Memoize popoverProps to avoid returning a new object every time.
	const popoverProps: BorderControlProps[ '__unstablePopoverProps' ] =
		useMemo(
			() =>
				popoverPlacement
					? {
							placement: popoverPlacement,
							offset: popoverOffset,
							anchor: popoverAnchor,
							shift: true,
						}
					: undefined,
			[ popoverPlacement, popoverOffset, popoverAnchor ]
		);

	const sharedBorderControlProps = {
		colors,
		disableCustomColors,
		disableCustomWidth,
		enableAlpha,
		enableStyle,
		isCompact: true,
		widthPresets,
		__experimentalIsRenderedInSidebar,
	};

	// The border values are physical sides, so the left control must stay on
	// the left of the box in RTL, where the grid places the first column on the
	// right.
	const rtl = isRTL();
	const leftControl = (
		<BorderControl
			className={ rtl ? rightAlignedClassName : undefined }
			hideLabelFromVision
			label={ __( 'Left border' ) }
			onChange={ ( newBorder ) => onChange( newBorder, 'left' ) }
			__unstablePopoverProps={ popoverProps }
			value={ value?.left }
			{ ...sharedBorderControlProps }
		/>
	);
	const rightControl = (
		<BorderControl
			className={ rtl ? undefined : rightAlignedClassName }
			hideLabelFromVision
			label={ __( 'Right border' ) }
			onChange={ ( newBorder ) => onChange( newBorder, 'right' ) }
			__unstablePopoverProps={ popoverProps }
			value={ value?.right }
			{ ...sharedBorderControlProps }
		/>
	);

	const mergedRef = useMergeRefs( [ setPopoverAnchor, forwardedRef ] );

	return (
		<Grid { ...otherProps } ref={ mergedRef } gap={ 3 }>
			<BorderBoxControlVisualizer value={ value } />

			<BorderControl
				className={ centeredClassName }
				hideLabelFromVision
				label={ __( 'Top border' ) }
				onChange={ ( newBorder ) => onChange( newBorder, 'top' ) }
				__unstablePopoverProps={ popoverProps }
				value={ value?.top }
				{ ...sharedBorderControlProps }
			/>
			{ rtl ? rightControl : leftControl }
			{ rtl ? leftControl : rightControl }
			<BorderControl
				className={ centeredClassName }
				hideLabelFromVision
				label={ __( 'Bottom border' ) }
				onChange={ ( newBorder ) => onChange( newBorder, 'bottom' ) }
				__unstablePopoverProps={ popoverProps }
				value={ value?.bottom }
				{ ...sharedBorderControlProps }
			/>
		</Grid>
	);
};

const ConnectedBorderBoxControlSplitControls = contextConnect(
	BorderBoxControlSplitControls,
	'BorderBoxControlSplitControls'
);
export default ConnectedBorderBoxControlSplitControls;
