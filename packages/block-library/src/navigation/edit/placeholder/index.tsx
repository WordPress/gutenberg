import clsx from 'clsx';
import {
	Button as WCButton,
	Spinner as WCSpinner,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { navigation, Icon } from '@wordpress/icons';
import { speak } from '@wordpress/a11y';
import { useEffect } from '@wordpress/element';
import { useEntityRecords } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import {
	privateApis as blockEditorPrivateApis,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import PlaceholderPreview from './placeholder-preview';
import NavigationMenuSelector from '../navigation-menu-selector';
import type { NavigationPlaceholderProps } from '../../types';
import { unlock } from '../../../lock-unlock';

const { Placeholder } = unlock( blockEditorPrivateApis );

export default function NavigationPlaceholder( {
	isSelected,
	currentMenuId,
	clientId,
	canUserCreateNavigationMenus = false,
	isResolvingCanUserCreateNavigationMenus,
	onSelectNavigationMenu,
	onSelectClassicMenu,
	onCreateEmpty,
}: NavigationPlaceholderProps ) {
	const { isResolving: isResolvingMenus, hasResolved: hasResolvedMenus } =
		useEntityRecords(
			'root',
			'menu',
			{ per_page: -1, context: 'view' },
			{ enabled: canUserCreateNavigationMenus }
		);

	// Classic menus are only loaded for users who can import them.
	const hasResolvedSetupOptions =
		hasResolvedMenus || ! canUserCreateNavigationMenus;

	useEffect( () => {
		if ( ! isSelected ) {
			return;
		}

		if ( isResolvingMenus ) {
			speak( __( 'Loading navigation block setup options…' ) );
		}

		if ( hasResolvedSetupOptions ) {
			speak( __( 'Navigation block setup options ready.' ) );
		}
	}, [ hasResolvedSetupOptions, isResolvingMenus, isSelected ] );

	const isResolvingActions =
		isResolvingMenus && isResolvingCanUserCreateNavigationMenus;
	// The placeholder's shadow root doesn't see the block's classes.
	const isVertical = useSelect(
		( select ) =>
			select( blockEditorStore ).getBlockAttributes( clientId )
				?.orientation === 'vertical',
		[ clientId ]
	);

	return (
		<>
			<Placeholder
				className={ clsx( 'wp-block-navigation-placeholder', {
					'is-vertical': isVertical,
				} ) }
			>
				{
					// The <PlaceholderPreview> component is displayed conditionally via CSS depending on
					// whether the block is selected or not. This is achieved via CSS to avoid
					// component re-renders
				 }
				<PlaceholderPreview isVisible={ ! isSelected } />
				<div
					aria-hidden={ ! isSelected ? true : undefined }
					className="wp-block-navigation-placeholder__controls"
				>
					<div className="wp-block-navigation-placeholder__actions">
						<div className="wp-block-navigation-placeholder__actions__indicator">
							<Icon icon={ navigation } /> { __( 'Navigation' ) }
						</div>

						<hr />

						{ isResolvingActions && <WCSpinner /> }

						<NavigationMenuSelector
							currentMenuId={ currentMenuId }
							clientId={ clientId }
							onSelectNavigationMenu={ onSelectNavigationMenu }
							onSelectClassicMenu={ onSelectClassicMenu }
							onCreateNew={ onCreateEmpty }
						/>

						<hr />

						{ canUserCreateNavigationMenus && (
							<WCButton
								__next40pxDefaultSize
								variant="tertiary"
								onClick={ onCreateEmpty }
							>
								{ __( 'Start empty' ) }
							</WCButton>
						) }
					</div>
				</div>
			</Placeholder>
		</>
	);
}
