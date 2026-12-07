import {
	Button,
	Dropdown,
	RangeControl,
	__experimentalDropdownContentWrapper as DropdownContentWrapper,
} from '@wordpress/components';
import {
	__experimentalColorGradientControl as ColorGradientControl,
	__experimentalUseMultipleOriginColorsAndGradients as useMultipleOriginColorsAndGradients,
} from '@wordpress/block-editor';
import { Fieldset, RadioGroupControl, Stack } from '@wordpress/ui';
import { __, isRTL } from '@wordpress/i18n';
import { getDropCapOptions } from './drop-cap';
import type { DropCapControlProps, DropCapOptions } from './types';

const PRESET_ITEMS = [
	{ value: 'default', label: __( 'Default' ) },
	{ value: 'small', label: __( 'Small' ) },
	{ value: 'large', label: __( 'Large' ) },
	{ value: 'raised', label: __( 'Raised' ) },
	{ value: 'hanging', label: __( 'Hanging' ) },
];

export default function DropCapOptionsControl( {
	attributes,
	setAttributes,
}: Pick< DropCapControlProps, 'attributes' | 'setAttributes' > ) {
	const options = getDropCapOptions( attributes.dropCapOptions );
	const colorSettings = useMultipleOriginColorsAndGradients();
	const colors = colorSettings.colors.flatMap(
		( palette ) => palette.colors
	);
	const setOptions = ( changes: Partial< DropCapOptions > ) => {
		const nextOptions = { ...options, ...changes };
		setAttributes( {
			dropCap: true,
			dropCapOptions: Object.values( nextOptions ).some(
				( value ) => value !== undefined
			)
				? nextOptions
				: undefined,
		} );
	};
	const resolveColor = ( value?: string ) => {
		const preset = colors.find(
			( color ) => value === `var(--wp--preset--color--${ color.slug })`
		);
		return {
			colorValue: preset?.color ?? value,
			colorSlug: preset?.slug,
		};
	};

	return (
		<Dropdown
			expandOnMobile
			headerTitle={ __( 'Drop cap' ) }
			popoverProps={ {
				placement: isRTL() ? 'right-start' : 'left-start',
				flip: false,
				'aria-label': __( 'Drop cap options' ),
			} }
			renderToggle={ ( { isOpen, onToggle } ) => (
				<Button
					__next40pxDefaultSize
					label={ __( 'Drop cap options' ) }
					onClick={ onToggle }
					aria-expanded={ isOpen }
					variant="tertiary"
					icon={
						<span
							aria-hidden="true"
							className={ `block-library-paragraph__drop-cap-preview is-${ options.preset ?? 'default' }` }
						>
							A
						</span>
					}
				/>
			) }
			renderContent={ () => (
				<DropdownContentWrapper
					paddingSize="medium"
					className="block-library-paragraph__drop-cap-options"
				>
					<Stack direction="column" gap="lg">
						<RadioGroupControl
							label={ __( 'Drop cap layout' ) }
							items={ PRESET_ITEMS }
							value={ options.preset ?? 'default' }
							onValueChange={ ( preset ) =>
								setOptions( {
									preset:
										preset === 'default'
											? undefined
											: ( preset as DropCapOptions[ 'preset' ] ),
								} )
							}
						/>
						{ ( colors.length > 0 ||
							! colorSettings.disableCustomColors ) &&
							(
								[
									[ 'color', __( 'Text' ) ],
									[ 'backgroundColor', __( 'Background' ) ],
								] as const
							 ).map( ( [ key, label ] ) => (
								<Fieldset.Root key={ key }>
									<Fieldset.Legend>{ label }</Fieldset.Legend>
									<ColorGradientControl
										{ ...colorSettings }
										{ ...resolveColor( options[ key ] ) }
										showTitle={ false }
										onColorChange={ ( color, slug ) =>
											setOptions( {
												[ key ]: slug
													? `var(--wp--preset--color--${ slug })`
													: color,
											} )
										}
										clearable
										enableAlpha
									/>
								</Fieldset.Root>
							) ) }
						<RangeControl
							label={ __( 'Radius (px)' ) }
							value={ options.borderRadius }
							onChange={ ( borderRadius ) =>
								setOptions( { borderRadius } )
							}
							min={ 0 }
							max={ 100 }
							allowReset
						/>
					</Stack>
				</DropdownContentWrapper>
			) }
		/>
	);
}
