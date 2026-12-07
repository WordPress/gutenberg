import {
	__experimentalToggleGroupControl as ToggleGroupControl,
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
} from '@wordpress/components';
import { __, _x } from '@wordpress/i18n';
import {
	isValidImageCaptionPosition,
	type ImageCaptionPosition,
} from './image-caption-position';

export function ImageCaptionPositionControl( {
	value,
	onChange,
	help,
	disabled,
}: {
	value?: ImageCaptionPosition;
	onChange: ( value: ImageCaptionPosition ) => void;
	help?: string;
	disabled?: boolean;
} ) {
	return (
		<ToggleGroupControl
			label={ __( 'Image caption position' ) }
			value={ value ?? '' }
			disabled={ disabled }
			onChange={ ( nextValue ) => {
				if ( isValidImageCaptionPosition( nextValue ) ) {
					onChange( nextValue );
				}
			} }
			help={ help }
			isBlock
		>
			<ToggleGroupControlOption
				value="overlay"
				label={ _x( 'Overlay', 'Image caption position' ) }
			/>
			<ToggleGroupControlOption
				value="outside"
				label={ __( 'Outside image' ) }
			/>
		</ToggleGroupControl>
	);
}
