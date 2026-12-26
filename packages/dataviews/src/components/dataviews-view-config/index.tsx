import {
	Button as WCButton,
	__experimentalDropdownContentWrapper as DropdownContentWrapper,
	Dropdown,
	__experimentalToggleGroupControl as ToggleGroupControl,
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
	__experimentalToggleGroupControlOptionIcon as ToggleGroupControlOptionIcon,
	__experimentalHeading as Heading,
} from '@wordpress/components';
import { __, _x } from '@wordpress/i18n';
import { memo, useContext, useMemo } from '@wordpress/element';
import { cog } from '@wordpress/icons';
import warning from '@wordpress/warning';
import { useInstanceId } from '@wordpress/compose';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of Button, pending WordPress/gutenberg#76135.
	Button,
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of the new Menu, pending WordPress/gutenberg#76135.
	Menu,
	SelectControl,
	Stack,
	Tabs,
} from '@wordpress/ui';
import { SORTING_DIRECTIONS, sortIcons, sortLabels } from '../../constants';
import { VIEW_LAYOUTS } from '../dataviews-layouts';
import type { View } from '../../types';
import DataViewsContext from '../dataviews-context';
import { PropertiesSection } from './properties-section';
import getHideableFields from '../../utils/get-hideable-fields';

const DATAVIEWS_CONFIG_POPOVER_PROPS = {
	className: 'dataviews-config__popover',
	placement: 'bottom-end',
	offset: 9,
} as const;

export function ViewTypeMenu() {
	const { view, onChangeView, defaultLayouts } =
		useContext( DataViewsContext );
	const availableLayouts = Object.keys( defaultLayouts );
	if ( availableLayouts.length <= 1 ) {
		return null;
	}
	const activeView = VIEW_LAYOUTS.find( ( v ) => view.type === v.type );
	return (
		<Menu.Root>
			<Menu.Trigger
				render={
					<WCButton
						size="compact"
						icon={ activeView?.icon }
						label={ __( 'Layout' ) }
					/>
				}
			/>
			<Menu.Popup>
				<Menu.RadioGroup
					value={ view.type }
					onValueChange={ ( value: string ) => {
						switch ( value ) {
							case 'list':
							case 'grid':
							case 'table':
							case 'pickerGrid':
							case 'pickerTable':
							case 'pickerActivity':
							case 'activity':
								const viewWithoutLayout = { ...view };
								if ( 'layout' in viewWithoutLayout ) {
									delete viewWithoutLayout.layout;
								}
								// Density defaults apply at render time. Only carry the user's choice.
								const defaults: Partial< View > = {
									...defaultLayouts[ value ],
								};
								delete defaults.density;
								return onChangeView( {
									...viewWithoutLayout,
									type: value,
									...defaults,
								} as View );
						}
						warning( 'Invalid dataview' );
					} }
				>
					{ availableLayouts.map( ( layout ) => {
						const config = VIEW_LAYOUTS.find(
							( v ) => v.type === layout
						);
						if ( ! config ) {
							return null;
						}
						return (
							<Menu.RadioItem
								key={ layout }
								value={ layout }
								closeOnClick
							>
								<Menu.ItemLabel>
									{ config.label }
								</Menu.ItemLabel>
							</Menu.RadioItem>
						);
					} ) }
				</Menu.RadioGroup>
			</Menu.Popup>
		</Menu.Root>
	);
}

function SortFieldControl() {
	const { view, fields, onChangeView } = useContext( DataViewsContext );
	const orderOptions = useMemo( () => {
		const sortableFields = fields.filter(
			( field ) => field.enableSorting !== false
		);
		return sortableFields.map( ( field ) => {
			return {
				label: field.label,
				value: field.id,
			};
		} );
	}, [ fields ] );
	const selectedSortItem =
		orderOptions.find( ( item ) => item.value === view.sort?.field ) ??
		orderOptions[ 0 ];

	if ( ! selectedSortItem ) {
		return null;
	}

	return (
		<SelectControl
			label={ __( 'Sort by' ) }
			value={ selectedSortItem }
			items={ orderOptions }
			onValueChange={ ( item ) => {
				if (
					! item ||
					item.value === null ||
					item.value === selectedSortItem.value
				) {
					return;
				}
				onChangeView( {
					...view,
					sort: {
						direction: view?.sort?.direction || 'desc',
						field: item.value,
					},
					showLevels: false,
				} );
			} }
		/>
	);
}

function SortDirectionControl() {
	const { view, fields, onChangeView } = useContext( DataViewsContext );

	const sortableFields = fields.filter(
		( field ) => field.enableSorting !== false
	);
	if ( sortableFields.length === 0 ) {
		return null;
	}

	let value = view.sort?.direction;
	if ( ! value && view.sort?.field ) {
		value = 'desc';
	}
	return (
		<ToggleGroupControl
			className="dataviews-view-config__sort-direction"
			isBlock
			label={ __( 'Order' ) }
			value={ value }
			onChange={ ( newDirection ) => {
				if ( newDirection === 'asc' || newDirection === 'desc' ) {
					onChangeView( {
						...view,
						sort: {
							direction: newDirection,
							field:
								view.sort?.field ||
								// If there is no field assigned as the sorting field assign the first sortable field.
								fields.find(
									( field ) => field.enableSorting !== false
								)?.id ||
								'',
						},
						showLevels: false,
					} );
					return;
				}
				warning( 'Invalid direction' );
			} }
		>
			{ SORTING_DIRECTIONS.map( ( direction ) => {
				return (
					<ToggleGroupControlOptionIcon
						key={ direction }
						value={ direction }
						icon={ sortIcons[ direction ] }
						label={ sortLabels[ direction ] }
					/>
				);
			} ) }
		</ToggleGroupControl>
	);
}

function ItemsPerPageControl() {
	const { view, config, onChangeView } = useContext( DataViewsContext );
	const { infiniteScrollEnabled } = view;
	if (
		! config ||
		! config.perPageSizes ||
		config.perPageSizes.length < 2 ||
		config.perPageSizes.length > 6 ||
		infiniteScrollEnabled
	) {
		return null;
	}

	return (
		<ToggleGroupControl
			isBlock
			label={ __( 'Items per page' ) }
			value={ view.perPage || 10 }
			onChange={ ( newItemsPerPage ) => {
				const newItemsPerPageNumber =
					typeof newItemsPerPage === 'number' ||
					newItemsPerPage === undefined
						? newItemsPerPage
						: parseInt( newItemsPerPage, 10 );
				onChangeView( {
					...view,
					perPage: newItemsPerPageNumber,
					page: 1,
				} );
			} }
		>
			{ config.perPageSizes.map( ( value ) => {
				return (
					<ToggleGroupControlOption
						key={ value }
						value={ value }
						label={ value.toString() }
					/>
				);
			} ) }
		</ToggleGroupControl>
	);
}

function ResetViewButton() {
	const { onReset } = useContext( DataViewsContext );

	// Don't render if no persistence support (onReset is undefined)
	if ( onReset === undefined ) {
		return null;
	}

	const isDisabled = onReset === false;

	return (
		<div className="dataviews-view-config__footer">
			<Button
				variant="outline"
				disabled={ isDisabled }
				focusableWhenDisabled
				className="dataviews-view-config__reset-button"
				onClick={ () => {
					if ( typeof onReset === 'function' ) {
						onReset();
					}
				} }
			>
				{ __( 'Reset view' ) }
			</Button>
		</div>
	);
}

function AppearanceSection() {
	const { view } = useContext( DataViewsContext );
	const activeLayout = VIEW_LAYOUTS.find(
		( layout ) => layout.type === view.type
	);
	return (
		<Stack direction="column" gap="lg">
			<Stack
				direction="row"
				gap="sm"
				className="dataviews-view-config__sort-controls"
			>
				<SortFieldControl />
				<SortDirectionControl />
			</Stack>
			{ !! activeLayout?.viewConfigOptions && (
				<activeLayout.viewConfigOptions />
			) }
			<ItemsPerPageControl />
		</Stack>
	);
}

function ViewConfigContent() {
	const { view, fields } = useContext( DataViewsContext );
	const hasProperties = getHideableFields( view, fields ).length > 0;

	return (
		<Stack direction="column" className="dataviews-view-config" gap="xl">
			{ hasProperties ? (
				<Tabs.Root
					defaultValue="appearance"
					className="dataviews-view-config__tabs"
				>
					<Tabs.List
						variant="minimal"
						className="dataviews-view-config__tablist"
					>
						<Tabs.Tab
							value="appearance"
							className="dataviews-view-config__tab"
						>
							{ __( 'Appearance' ) }
						</Tabs.Tab>
						<Tabs.Tab
							value="properties"
							className="dataviews-view-config__tab"
						>
							{ __( 'Properties' ) }
						</Tabs.Tab>
					</Tabs.List>
					<Tabs.Panel
						value="appearance"
						className="dataviews-view-config__panel"
						keepMounted
					>
						<AppearanceSection />
					</Tabs.Panel>
					<Tabs.Panel
						value="properties"
						className="dataviews-view-config__panel"
						keepMounted
					>
						<PropertiesSection showLabel={ false } />
					</Tabs.Panel>
				</Tabs.Root>
			) : (
				<>
					<Heading
						level={ 2 }
						className="dataviews-settings-section__title"
					>
						{ __( 'Appearance' ) }
					</Heading>
					<AppearanceSection />
				</>
			) }
			<ResetViewButton />
		</Stack>
	);
}

export function DataviewsViewConfigDropdown() {
	const { onReset } = useContext( DataViewsContext );
	const popoverId = useInstanceId(
		_DataViewsViewConfig,
		'dataviews-view-config-dropdown'
	);
	const isModified = typeof onReset === 'function';
	return (
		<Dropdown
			expandOnMobile
			popoverProps={ {
				...DATAVIEWS_CONFIG_POPOVER_PROPS,
				id: popoverId,
			} }
			renderToggle={ ( { onToggle, isOpen } ) => {
				return (
					<div className="dataviews-view-config__toggle-wrapper">
						<WCButton
							size="compact"
							icon={ cog }
							label={ _x(
								'View options',
								'View is used as a noun'
							) }
							onClick={ onToggle }
							aria-expanded={ isOpen ? 'true' : 'false' }
							aria-controls={ popoverId }
						/>
						{ isModified && (
							<span className="dataviews-view-config__modified-indicator" />
						) }
					</div>
				);
			} }
			renderContent={ () => (
				<DropdownContentWrapper
					paddingSize="medium"
					className="dataviews-config__popover-content-wrapper"
				>
					<ViewConfigContent />
				</DropdownContentWrapper>
			) }
		/>
	);
}

function _DataViewsViewConfig() {
	return (
		<>
			<ViewTypeMenu />
			<DataviewsViewConfigDropdown />
		</>
	);
}

const DataViewsViewConfig = memo( _DataViewsViewConfig );

export default DataViewsViewConfig;
