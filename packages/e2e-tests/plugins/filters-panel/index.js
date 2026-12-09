( function () {
	const el = wp.element.createElement;
	const { Fragment } = wp.element;
	const { addFilter } = wp.hooks;
	const { createHigherOrderComponent } = wp.compose;
	const { hasBlockSupport } = wp.blocks;
	const { InspectorControls, useStyleOverride } = wp.blockEditor;
	const { ToggleControl, __experimentalToolsPanelItem: ToolsPanelItem } =
		wp.components;

	const FILTER =
		'<filter id="e2e-motion-blur" x="-10%" y="0" width="120%" height="100%" color-interpolation-filters="sRGB">' +
		'<feGaussianBlur stdDeviation="12 0" />' +
		'</filter>';

	function hasSupport( nameOrSettings ) {
		return hasBlockSupport( nameOrSettings, 'filter.duotone' );
	}

	addFilter(
		'blocks.registerBlockType',
		'e2e/filters-panel/attribute',
		( settings ) => {
			if ( ! hasSupport( settings ) ) {
				return settings;
			}
			return {
				...settings,
				attributes: {
					...settings.attributes,
					motionBlur: { type: 'boolean', default: false },
				},
			};
		}
	);

	addFilter(
		'editor.BlockEdit',
		'e2e/filters-panel/control',
		createHigherOrderComponent(
			( BlockEdit ) => ( props ) => {
				if ( ! hasSupport( props.name ) ) {
					return el( BlockEdit, props );
				}
				const { attributes, setAttributes, clientId } = props;
				return el(
					Fragment,
					null,
					el( BlockEdit, props ),
					el(
						InspectorControls,
						{
							group: 'filter',
							resetAllFilter: ( blockAttributes ) => ( {
								...blockAttributes,
								motionBlur: false,
							} ),
						},
						el(
							ToolsPanelItem,
							{
								label: 'Motion blur',
								hasValue: () => attributes.motionBlur,
								onDeselect: () =>
									setAttributes( { motionBlur: false } ),
								panelId: clientId,
							},
							el( ToggleControl, {
								label: 'Motion blur',
								checked: attributes.motionBlur,
								onChange: ( motionBlur ) =>
									setAttributes( { motionBlur } ),
							} )
						)
					)
				);
			},
			'withMotionBlurControl'
		)
	);

	addFilter(
		'editor.BlockListBlock',
		'e2e/filters-panel/canvas',
		createHigherOrderComponent(
			( BlockListBlock ) => ( props ) => {
				const isOn = !! props.attributes.motionBlur;
				useStyleOverride( {
					css: isOn
						? '.is-e2e-motion-blur img { filter: url(#e2e-motion-blur); }'
						: undefined,
					svg: isOn ? FILTER : undefined,
				} );
				return el( BlockListBlock, {
					...props,
					className: isOn
						? [ props.className, 'is-e2e-motion-blur' ]
								.filter( Boolean )
								.join( ' ' )
						: props.className,
				} );
			},
			'withMotionBlur'
		)
	);
} )();
