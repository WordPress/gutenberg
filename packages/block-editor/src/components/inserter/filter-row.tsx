import type { ReactNode } from 'react';
import { Select, Stack } from '@wordpress/ui';

export type FilterOption< Value extends string = string > = {
	value: Value;
	label: string;
	/** Listed, but not available with what the other filters have selected. */
	disabled?: boolean;
};

type FilterSelectProps< Value extends string > = {
	/**
	 * What the filter chooses, such as "Source". The trigger only shows the
	 * selected option, so this is the name assistive technology reads.
	 */
	label: string;
	/**
	 * Every option is a choice of its own, "All" included: an option without
	 * a value would read as the filter being empty.
	 */
	options: FilterOption< Value >[];
	value: Value;
	onChange: ( value: Value ) => void;
};

/**
 * One filter of an inserter tab: a low-profile select that shows the selected
 * option and lists the others in a popup, however many there are.
 */
export function FilterSelect< Value extends string = string >( {
	label,
	options,
	value,
	onChange,
}: FilterSelectProps< Value > ) {
	return (
		<Select.Root< Value >
			items={ options }
			value={ value }
			onValueChange={ ( nextValue ) => {
				if ( nextValue !== null ) {
					onChange( nextValue );
				}
			} }
		>
			<Select.Trigger
				variant="minimal"
				size="compact"
				aria-label={ label }
			/>
			<Select.Popup width="content">
				{ options.map( ( option ) => (
					<Select.Item
						key={ option.value }
						value={ option.value }
						disabled={ option.disabled }
					>
						<Select.ItemLabel>{ option.label }</Select.ItemLabel>
					</Select.Item>
				) ) }
			</Select.Popup>
		</Select.Root>
	);
}

/**
 * The row of filters between the search and the content of an inserter tab.
 * The Patterns and Media tabs share it, so they browse alike. It wraps when
 * the filters don't fit the width of the sidebar.
 */
export function FilterRow( { children }: { children: ReactNode } ) {
	return (
		<Stack
			direction="row"
			align="center"
			gap="sm"
			wrap="wrap"
			className="block-editor-inserter__filter-row"
		>
			{ children }
		</Stack>
	);
}
