import clsx from 'clsx';
import { isRTL } from '@wordpress/i18n';
import styles from '../style.module.scss';
import type { WordPressComponentProps } from '../../context';
import { useContextSystem } from '../../context';
import type { Border } from '../../border-control/types';
import type { VisualizerProps } from '../types';

const borderBoxStyleWithFallback = ( border?: Border ) => {
	const {
		color = 'var(--wpds-color-stroke-surface-neutral)',
		style = 'solid',
		width = 'var(--wpds-border-width-xs)',
	} = border || {};

	const clampedWidth = `clamp(1px, ${ width }, 10px)`;
	const hasVisibleBorder = ( !! width && width !== '0' ) || !! color;
	const borderStyle = hasVisibleBorder ? style || 'solid' : style;

	return `${ color } ${ borderStyle } ${ clampedWidth }`;
};

export function useBorderBoxControlVisualizer(
	props: WordPressComponentProps< VisualizerProps, 'div' >
) {
	const { className, style, value, ...otherProps } = useContextSystem(
		props,
		'BorderBoxControlVisualizer'
	);

	const rtl = isRTL();

	return {
		...otherProps,
		className: clsx( styles.visualizer, className ),
		style: {
			...style,
			'--wp-components-border-box-visualizer-top':
				borderBoxStyleWithFallback( value?.top ),
			'--wp-components-border-box-visualizer-bottom':
				borderBoxStyleWithFallback( value?.bottom ),
			// Border values are physical sides, but the CSS uses logical properties,
			// so swap left and right in RTL to keep each border on its own side.
			'--wp-components-border-box-visualizer-start':
				borderBoxStyleWithFallback( rtl ? value?.right : value?.left ),
			'--wp-components-border-box-visualizer-end':
				borderBoxStyleWithFallback( rtl ? value?.left : value?.right ),
		},
		value,
	};
}
