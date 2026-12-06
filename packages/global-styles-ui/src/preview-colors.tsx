import {
	__experimentalHStack as HStack,
	__unstableMotion as motion,
} from '@wordpress/components';
import PresetColors from './preset-colors';
import PreviewWrapper from './preview-wrapper';

const firstFrameVariants = {
	start: {
		scale: 1,
		opacity: 1,
	},
	hover: {
		scale: 0,
		opacity: 0,
	},
};

interface StylesPreviewColorsProps {
	label?: string;
	isFocused?: boolean;
	withHoverView?: boolean;
}

const StylesPreviewColors = ( {
	label,
	isFocused,
	withHoverView,
}: StylesPreviewColorsProps ) => {
	return (
		<PreviewWrapper
			label={ label }
			isFocused={ isFocused }
			withHoverView={ withHoverView }
		>
			{ ( { key } ) => (
				<motion.div
					key={ key }
					variants={ firstFrameVariants }
					style={ {
						height: '100%',
						overflow: 'hidden',
					} }
				>
					<HStack
						className="global-styles-ui-preview__colors"
						spacing={ 0 }
						justify="center"
						style={ {
							height: '100%',
							overflow: 'hidden',
						} }
					>
						<PresetColors />
					</HStack>
				</motion.div>
			) }
		</PreviewWrapper>
	);
};

export default StylesPreviewColors;
