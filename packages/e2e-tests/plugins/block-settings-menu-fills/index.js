( function () {
	const { createElement: el, Fragment, useState } = wp.element;
	const { MenuGroup, MenuItem, Modal } = wp.components;
	const { BlockSettingsMenuControls } = wp.blockEditor;
	const { PluginBlockSettingsMenuItem } = wp.editor;
	const { SVG, Path } = wp.primitives;
	const { registerPlugin } = wp.plugins;

	function notifyClick( label, selectedBlocks ) {
		const message = selectedBlocks
			? `Clicked "${ label }" for ${ selectedBlocks.join( ', ' ) }`
			: `Clicked "${ label }"`;
		wp.data.dispatch( 'core/notices' ).createNotice( 'info', message, {
			id: 'block-settings-menu-fills',
			type: 'snackbar',
		} );
	}

	function closingItem( label, { onClose, selectedBlocks }, props ) {
		return el(
			MenuItem,
			{
				...props,
				onClick() {
					notifyClick( label, selectedBlocks );
					onClose();
				},
			},
			label
		);
	}

	const svgIcon = el(
		SVG,
		{ xmlns: 'http://www.w3.org/2000/svg', viewBox: '0 0 24 24' },
		el( Path, { d: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z' } )
	);

	// A component of the plugin's own, which the menu can't look into.
	function WrapperComponentFill( fillProps ) {
		return closingItem( 'Wrapper component fill', fillProps );
	}

	function BlockSettingsMenuFills() {
		const [ isModalOpen, setIsModalOpen ] = useState( false );
		return el(
			Fragment,
			null,
			el( BlockSettingsMenuControls, null, ( fillProps ) =>
				closingItem( 'Fill closing the menu', fillProps )
			),
			el( BlockSettingsMenuControls, null, ( fillProps ) =>
				el(
					Fragment,
					null,
					closingItem( 'Fill with a dashicon', fillProps, {
						icon: 'admin-generic',
					} ),
					closingItem( 'Fill with an SVG icon', fillProps, {
						icon: svgIcon,
					} )
				)
			),
			// Children given as elements get no fill props, so no onClose.
			el(
				BlockSettingsMenuControls,
				null,
				el(
					MenuItem,
					{
						onClick: () => notifyClick( 'Fill without onClose' ),
					},
					'Fill without onClose'
				),
				el(
					MenuItem,
					{
						disabled: true,
						onClick: () => notifyClick( 'Disabled fill' ),
					},
					'Disabled fill'
				)
			),
			el( BlockSettingsMenuControls, null, ( fillProps ) =>
				el(
					MenuGroup,
					{ label: 'Plugin group' },
					closingItem( 'Grouped fill one', fillProps ),
					closingItem( 'Grouped fill two', fillProps )
				)
			),
			el( BlockSettingsMenuControls, null, ( fillProps ) => [
				closingItem( 'Array fill one', fillProps, { key: 'one' } ),
				closingItem( 'Array fill two', fillProps, { key: 'two' } ),
			] ),
			el( BlockSettingsMenuControls, null, ( fillProps ) =>
				el( WrapperComponentFill, fillProps )
			),
			el( PluginBlockSettingsMenuItem, {
				allowedBlocks: [ 'core/paragraph' ],
				icon: 'smiley',
				label: 'Paragraph only fill',
				onClick: () => notifyClick( 'Paragraph only fill' ),
			} ),
			el( PluginBlockSettingsMenuItem, {
				icon: 'smiley',
				label: 'Small fill',
				small: true,
				onClick: () => notifyClick( 'Small fill' ),
			} ),
			el( BlockSettingsMenuControls, null, ( { onClose } ) =>
				el(
					MenuItem,
					{
						onClick() {
							onClose();
							setIsModalOpen( true );
						},
					},
					'Fill opening a modal'
				)
			),
			isModalOpen &&
				el(
					Modal,
					{
						title: 'Plugin modal',
						onRequestClose: () => setIsModalOpen( false ),
					},
					'Content'
				)
		);
	}

	registerPlugin( 'block-settings-menu-fills', {
		render: BlockSettingsMenuFills,
	} );
} )();
