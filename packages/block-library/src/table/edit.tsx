import clsx from 'clsx';
import type { BlockEditProps } from '@wordpress/blocks';
import {
	memo,
	useCallback,
	useEffect,
	useRef,
	useState,
} from '@wordpress/element';
import {
	InspectorControls,
	BlockControls,
	RichText,
	BlockIcon,
	BlockVerticalAlignmentControl,
	useBlockProps,
	__experimentalUseColorProps as useColorProps,
	__experimentalUseBorderProps as useBorderProps,
	useBackgroundProps,
	useBlockEditingMode,
} from '@wordpress/block-editor';
import { __, _x, isRTL } from '@wordpress/i18n';
import {
	Button as WCButton,
	Placeholder,
	TextControl,
	ToggleControl,
	ToolbarDropdownMenu,
	__experimentalHasSplitBorders as hasSplitBorders,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import {
	blockTable as icon,
	justifyCenter,
	justifyLeft,
	justifyRight,
	tableColumnAfter,
	tableColumnBefore,
	tableColumnDelete,
	tableRowAfter,
	tableRowBefore,
	tableRowDelete,
	table,
} from '@wordpress/icons';
import {
	createTable,
	updateSelectedCell,
	getCellAttribute,
	getCellRowspan,
	getCellColumnRange,
	insertRow,
	deleteRow,
	insertColumn,
	deleteColumn,
	toggleSection,
	isEmptyTableSection,
} from './state';
import { normalizeVerticalAlignment } from './utils';
import { Caption } from '../utils/caption';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import type {
	CellProps,
	TableAttributes,
	TableSectionName,
	TableSelection,
	TSectionProps,
} from './types';

const ALIGNMENT_CONTROLS = [
	{
		icon: justifyLeft,
		title: __( 'Align column left' ),
		align: 'left',
	},
	{
		icon: justifyCenter,
		title: __( 'Align column center' ),
		align: 'center',
	},
	{
		icon: justifyRight,
		title: __( 'Align column right' ),
		align: 'right',
	},
];

const cellAriaLabel: Record< TableSectionName, string > = {
	head: __( 'Header cell text' ),
	body: __( 'Body cell text' ),
	foot: __( 'Footer cell text' ),
};

const placeholder: Partial< Record< TableSectionName, string > > = {
	head: _x( 'Header label', 'table header' ),
	foot: _x( 'Footer label', 'table footer' ),
};

function TSection( { name, ...props }: TSectionProps ) {
	const TagName = `t${ name }` as 'thead' | 'tbody' | 'tfoot';
	return <TagName { ...props } />;
}

function TableEdit( {
	attributes,
	setAttributes,
	insertBlocksAfter,
	isSelected: isSingleSelected,
}: BlockEditProps< TableAttributes > ) {
	const { hasFixedLayout, head, foot } = attributes;
	const [ initialRowCount, setInitialRowCount ] = useState< number | string >(
		2
	);
	const [ initialColumnCount, setInitialColumnCount ] = useState<
		number | string
	>( 2 );
	const [ selectedCell, setSelectedCell ] =
		useState< Extract< TableSelection, { type: 'cell' } > >();

	// Mirror of save: `has-link-color` belongs on the figure only.
	const colorProps = useColorProps( {
		...attributes,
		style: { ...attributes.style, elements: undefined },
	} );
	const borderProps = useBorderProps( attributes );
	const backgroundProps = useBackgroundProps( attributes );
	const textAlign = attributes?.style?.typography?.textAlign;
	const blockEditingMode = useBlockEditingMode();

	const tableRef = useRef< HTMLElement >( null );
	const [ hasTableCreated, setHasTableCreated ] = useState( false );

	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	/**
	 * Updates the initial column count used for table creation.
	 *
	 * @param count New initial column count.
	 */
	function onChangeInitialColumnCount( count: string ) {
		setInitialColumnCount( count );
	}

	/**
	 * Updates the initial row count used for table creation.
	 *
	 * @param count New initial row count.
	 */
	function onChangeInitialRowCount( count: string ) {
		setInitialRowCount( count );
	}

	/**
	 * Creates a table based on dimensions in local state.
	 *
	 * @param event Form submit event.
	 */
	function onCreateTable( event: React.FormEvent< HTMLFormElement > ) {
		event.preventDefault();

		setAttributes(
			createTable( {
				rowCount: parseInt( String( initialRowCount ), 10 ) || 2,
				columnCount: parseInt( String( initialColumnCount ), 10 ) || 2,
			} )
		);
		setHasTableCreated( true );
	}

	/**
	 * Toggles whether the table has a fixed layout or not.
	 */
	function onChangeFixedLayout() {
		setAttributes( { hasFixedLayout: ! hasFixedLayout } );
	}

	/**
	 * Changes the content of the currently selected cell.
	 *
	 * @param content A RichText content value.
	 */
	const onChange = useCallback(
		function ( content: string ) {
			if ( ! selectedCell ) {
				return;
			}

			setAttributes( ( currentAttributes ) =>
				updateSelectedCell(
					currentAttributes,
					selectedCell,
					( cellAttributes ) => ( {
						...cellAttributes,
						content,
					} )
				)
			);
		},
		[ selectedCell, setAttributes ]
	);

	/**
	 * Align text within the a column.
	 *
	 * @param align The new alignment to apply to the column.
	 */
	function onChangeColumnAlignment( align?: string ) {
		if ( ! selectedCell ) {
			return;
		}

		// Convert the cell selection to a column selection so that alignment
		// is applied to the entire column. Use the logical columns the cell
		// covers, so that merged cells align every column under them.
		const { columnIndex, colspan } = getCellColumnRange(
			attributes,
			selectedCell
		);
		const columnSelection = {
			type: 'column' as const,
			columnIndex,
			colspan,
		};

		const newAttributes = updateSelectedCell(
			attributes,
			columnSelection,
			( cellAttributes ) => ( {
				...cellAttributes,
				align,
			} )
		);
		setAttributes( newAttributes );
	}

	/**
	 * Get the alignment of the currently selected cell.
	 *
	 * @return The new alignment to apply to the column.
	 */
	function getCellAlignment(): string | undefined {
		if ( ! selectedCell ) {
			return undefined;
		}

		return getCellAttribute( attributes, selectedCell, 'align' );
	}

	const hasSelectedCell = Boolean(
		selectedCell && getCellAttribute( attributes, selectedCell, 'tag' )
	);

	const cellVerticalAlignment = selectedCell
		? normalizeVerticalAlignment(
				getCellAttribute(
					attributes,
					selectedCell,
					'verticalAlignment'
				)
			)
		: undefined;

	/**
	 * Vertically align content within the currently selected cell.
	 *
	 * @param alignment The new vertical alignment for the cell.
	 */
	function onChangeCellVerticalAlignment( alignment?: string ) {
		if ( ! selectedCell ) {
			return;
		}

		setAttributes( ( currentAttributes ) =>
			updateSelectedCell(
				currentAttributes,
				selectedCell,
				( cellAttributes ) => ( {
					...cellAttributes,
					verticalAlignment: normalizeVerticalAlignment( alignment ),
				} )
			)
		);
	}

	/**
	 * Add or remove a `head` table section.
	 */
	function onToggleHeaderSection() {
		setAttributes( toggleSection( attributes, 'head' ) );
	}

	/**
	 * Add or remove a `foot` table section.
	 */
	function onToggleFooterSection() {
		setAttributes( toggleSection( attributes, 'foot' ) );
	}

	/**
	 * Inserts a row at the currently selected row index, plus `delta`.
	 *
	 * @param delta Offset for selected row index at which to insert.
	 */
	function onInsertRow( delta: number ) {
		if ( ! selectedCell ) {
			return;
		}

		const { sectionName, rowIndex } = selectedCell;

		// Insert after all the rows the selected cell covers, so that a row
		// inserted after a cell with rowspan lands outside of its span.
		const newRowIndex =
			delta > 0
				? rowIndex + getCellRowspan( attributes, selectedCell )
				: rowIndex;

		setAttributes(
			insertRow( attributes, {
				sectionName,
				rowIndex: newRowIndex,
			} )
		);
		// Select the first cell of the new row.
		setSelectedCell( {
			sectionName,
			rowIndex: newRowIndex,
			columnIndex: 0,
			type: 'cell',
		} );
	}

	/**
	 * Inserts a row before the currently selected row.
	 */
	function onInsertRowBefore() {
		onInsertRow( 0 );
	}

	/**
	 * Inserts a row after the currently selected row.
	 */
	function onInsertRowAfter() {
		onInsertRow( 1 );
	}

	/**
	 * Deletes the currently selected row.
	 */
	function onDeleteRow() {
		if ( ! selectedCell ) {
			return;
		}

		const { sectionName, rowIndex } = selectedCell;

		setSelectedCell( undefined );
		setAttributes( deleteRow( attributes, { sectionName, rowIndex } ) );
	}

	/**
	 * Inserts a column at the currently selected column index, plus `delta`.
	 *
	 * @param delta Offset for selected column index at which to insert.
	 */
	function onInsertColumn( delta = 0 ) {
		if ( ! selectedCell ) {
			return;
		}

		const { sectionName, rowIndex } = selectedCell;

		// Use the logical columns the selected cell covers, so that a column
		// inserted after a cell with colspan lands after all of its columns.
		const { columnIndex, colspan } = getCellColumnRange(
			attributes,
			selectedCell
		);
		const newColumnIndex = delta > 0 ? columnIndex + colspan : columnIndex;

		setAttributes(
			insertColumn( attributes, {
				columnIndex: newColumnIndex,
			} )
		);
		// Select the cell in the new column. The selected cell's `columnIndex`
		// is its index in the row, not a logical column, and the new cell is
		// inserted right before or after the selected one in its row.
		setSelectedCell( {
			sectionName,
			rowIndex,
			columnIndex: selectedCell.columnIndex + delta,
			type: 'cell',
		} );
	}

	/**
	 * Inserts a column before the currently selected column.
	 */
	function onInsertColumnBefore() {
		onInsertColumn( 0 );
	}

	/**
	 * Inserts a column after the currently selected column.
	 */
	function onInsertColumnAfter() {
		onInsertColumn( 1 );
	}

	/**
	 * Deletes the currently selected column.
	 */
	function onDeleteColumn() {
		if ( ! selectedCell ) {
			return;
		}

		// Delete every logical column the selected cell covers, from the last
		// one, so that the indexes of the remaining ones don't shift.
		const { columnIndex, colspan } = getCellColumnRange(
			attributes,
			selectedCell
		);
		let newAttributes = attributes;
		for (
			let index = columnIndex + colspan - 1;
			index >= columnIndex;
			index--
		) {
			newAttributes = {
				...newAttributes,
				...deleteColumn( newAttributes, { columnIndex: index } ),
			};
		}

		setSelectedCell( undefined );
		setAttributes( newAttributes );
	}

	// Clear the selected cell when the block is deselected. Only react to the
	// block going from selected to deselected: a cell receives focus (and is
	// set as the selected cell) before the block itself becomes selected.
	const [ prevIsSingleSelected, setPrevIsSingleSelected ] =
		useState( isSingleSelected );
	if ( isSingleSelected !== prevIsSingleSelected ) {
		setPrevIsSingleSelected( isSingleSelected );
		if ( ! isSingleSelected ) {
			setSelectedCell( undefined );
		}
	}

	useEffect( () => {
		if ( hasTableCreated ) {
			(
				tableRef?.current?.querySelector(
					'td div[contentEditable="true"]'
				) as HTMLElement | null
			 )?.focus();
			setHasTableCreated( false );
		}
	}, [ hasTableCreated ] );

	const sections = ( [ 'head', 'body', 'foot' ] as const ).filter(
		( name ) => ! isEmptyTableSection( attributes[ name ] )
	);

	const tableControls = [
		{
			icon: tableRowBefore,
			title: __( 'Insert row before' ),
			isDisabled: ! selectedCell,
			onClick: onInsertRowBefore,
		},
		{
			icon: tableRowAfter,
			title: __( 'Insert row after' ),
			isDisabled: ! selectedCell,
			onClick: onInsertRowAfter,
		},
		{
			icon: tableRowDelete,
			title: __( 'Delete row' ),
			isDisabled: ! selectedCell,
			onClick: onDeleteRow,
		},
		{
			icon: tableColumnBefore,
			title: __( 'Insert column before' ),
			isDisabled: ! selectedCell,
			onClick: onInsertColumnBefore,
		},
		{
			icon: tableColumnAfter,
			title: __( 'Insert column after' ),
			isDisabled: ! selectedCell,
			onClick: onInsertColumnAfter,
		},
		{
			icon: tableColumnDelete,
			title: __( 'Delete column' ),
			isDisabled: ! selectedCell,
			onClick: onDeleteColumn,
		},
	];

	const renderedSections = sections.map( ( name ) => (
		<TSection name={ name } key={ name }>
			{ attributes[ name ].map( ( { cells }, rowIndex ) => (
				<tr key={ rowIndex }>
					{ cells.map( ( cellProps, columnIndex ) => {
						const isSelected =
							selectedCell?.sectionName === name &&
							selectedCell?.rowIndex === rowIndex &&
							selectedCell?.columnIndex === columnIndex;

						// Important - the Cell component is memoized to improve typing performance.
						// ensure all props passed have stable references.
						return (
							<Cell
								key={ columnIndex }
								name={ name }
								rowIndex={ rowIndex }
								columnIndex={ columnIndex }
								onChange={
									// Only pass the `onChange` handler to the selectedCell.
									// Cell components are memoized, so it's best to avoid
									// passing in a value that will cause all cells to re-render
									// whenever it changes.
									isSelected ? onChange : undefined
								}
								setSelectedCell={ setSelectedCell }
								{ ...cellProps }
							/>
						);
					} ) }
				</tr>
			) ) }
		</TSection>
	) );

	const isEmpty = ! sections.length;

	// Mirrors the RTL-aware fallback of `AlignmentControl`.
	const cellAlignment = getCellAlignment();
	const columnAlignmentIcon =
		ALIGNMENT_CONTROLS.find( ( { align } ) => align === cellAlignment )
			?.icon ?? ( isRTL() ? justifyRight : justifyLeft );
	const columnAlignmentControls = ALIGNMENT_CONTROLS.map( ( control ) => {
		const isActive = control.align === cellAlignment;
		return {
			...control,
			isActive,
			role: 'menuitemradio',
			onClick: () =>
				onChangeColumnAlignment( isActive ? undefined : control.align ),
		};
	} );

	return (
		<figure
			{ ...useBlockProps( {
				ref: tableRef,
				onFocus: ( event: React.FocusEvent< HTMLElement > ) => {
					if ( event.target === event.currentTarget ) {
						setSelectedCell( undefined );
					}
				},
			} ) }
		>
			{ ! isEmpty && blockEditingMode === 'default' && (
				<>
					<BlockControls group="block">
						<ToolbarDropdownMenu
							icon={ columnAlignmentIcon }
							label={ __( 'Align column content' ) }
							controls={ columnAlignmentControls }
							popoverProps={ { placement: 'bottom-start' } }
						/>
						{ hasSelectedCell && (
							<BlockVerticalAlignmentControl
								label={ __( 'Align cell content vertically' ) }
								value={ cellVerticalAlignment }
								onChange={ onChangeCellVerticalAlignment }
							/>
						) }
					</BlockControls>
					<BlockControls group="other">
						<ToolbarDropdownMenu
							icon={ table }
							label={ __( 'Edit table' ) }
							controls={ tableControls }
						/>
					</BlockControls>
				</>
			) }
			<InspectorControls>
				<ToolsPanel
					label={ __( 'Settings' ) }
					resetAll={ () => {
						setAttributes( {
							hasFixedLayout: true,
							head: [],
							foot: [],
						} );
					} }
					dropdownMenuProps={ dropdownMenuProps }
				>
					<ToolsPanelItem
						hasValue={ () => hasFixedLayout !== true }
						label={ __( 'Fixed width table cells' ) }
						onDeselect={ () =>
							setAttributes( { hasFixedLayout: true } )
						}
						isShownByDefault
					>
						<ToggleControl
							label={ __( 'Fixed width table cells' ) }
							checked={ !! hasFixedLayout }
							onChange={ onChangeFixedLayout }
						/>
					</ToolsPanelItem>
					{ ! isEmpty && (
						<>
							<ToolsPanelItem
								hasValue={ () =>
									( head &&
										head.length ) as unknown as boolean
								}
								label={ __( 'Header section' ) }
								onDeselect={ () =>
									setAttributes( { head: [] } )
								}
								isShownByDefault
							>
								<ToggleControl
									label={ __( 'Header section' ) }
									checked={ !! ( head && head.length ) }
									onChange={ onToggleHeaderSection }
								/>
							</ToolsPanelItem>
							<ToolsPanelItem
								hasValue={ () =>
									( foot &&
										foot.length ) as unknown as boolean
								}
								label={ __( 'Footer section' ) }
								onDeselect={ () =>
									setAttributes( { foot: [] } )
								}
								isShownByDefault
							>
								<ToggleControl
									label={ __( 'Footer section' ) }
									checked={ !! ( foot && foot.length ) }
									onChange={ onToggleFooterSection }
								/>
							</ToolsPanelItem>
						</>
					) }
				</ToolsPanel>
			</InspectorControls>
			{ ! isEmpty && (
				<table
					className={ clsx(
						colorProps.className,
						borderProps.className,
						backgroundProps.className,
						{
							'has-fixed-layout': hasFixedLayout,
							[ `has-text-align-${ textAlign }` ]: textAlign,
							// This is required in the editor only to overcome
							// the fact the editor rewrites individual border
							// widths into a shorthand format.
							'has-individual-borders': hasSplitBorders(
								attributes?.style?.border as Parameters<
									typeof hasSplitBorders
								>[ 0 ]
							),
						}
					) }
					style={ {
						...colorProps.style,
						...borderProps.style,
						...backgroundProps.style,
					} }
				>
					{ renderedSections }
				</table>
			) }
			{ isEmpty ? (
				<Placeholder
					label={ __( 'Table' ) }
					icon={ <BlockIcon icon={ icon } showColors /> }
					instructions={ __( 'Insert a table for sharing data.' ) }
				>
					<form
						className="blocks-table__placeholder-form"
						onSubmit={ onCreateTable }
					>
						<TextControl
							type="number"
							label={ __( 'Column count' ) }
							value={ initialColumnCount }
							onChange={ onChangeInitialColumnCount }
							min="1"
							className="blocks-table__placeholder-input"
						/>
						<TextControl
							type="number"
							label={ __( 'Row count' ) }
							value={ initialRowCount }
							onChange={ onChangeInitialRowCount }
							min="1"
							className="blocks-table__placeholder-input"
						/>
						<WCButton
							__next40pxDefaultSize
							variant="primary"
							type="submit"
						>
							{ __( 'Create Table' ) }
						</WCButton>
					</form>
				</Placeholder>
			) : (
				<Caption
					attributes={ attributes }
					setAttributes={ setAttributes }
					isSelected={ isSingleSelected }
					insertBlocksAfter={ insertBlocksAfter }
					label={ __( 'Table caption text' ) }
					onFocus={ () => setSelectedCell( undefined ) }
					showToolbarButton={
						isSingleSelected && blockEditingMode === 'default'
					}
				/>
			) }
		</figure>
	);
}

const Cell = memo( function ( {
	tag: CellTag,
	name,
	scope,
	colspan,
	rowspan,
	rowIndex,
	columnIndex,
	align,
	verticalAlignment,
	content,
	onChange,
	setSelectedCell,
}: CellProps ) {
	return (
		<CellTag
			scope={ CellTag === 'th' ? scope : undefined }
			colSpan={ colspan as unknown as number }
			rowSpan={ rowspan as unknown as number }
			data-vertical-align={ normalizeVerticalAlignment(
				verticalAlignment
			) }
			className={ clsx(
				{
					[ `has-text-align-${ align }` ]: align,
				},
				'wp-block-table__cell-content'
			) }
		>
			<RichText
				identifier={ `${ name }.${ rowIndex }.cells.${ columnIndex }.content` }
				value={ content as string }
				onChange={ onChange }
				onFocus={ () => {
					setSelectedCell( {
						sectionName: name,
						rowIndex,
						columnIndex,
						type: 'cell',
					} );
				} }
				aria-label={ cellAriaLabel[ name ] }
				placeholder={ placeholder[ name ] }
			/>
		</CellTag>
	);
} );

export default TableEdit;
