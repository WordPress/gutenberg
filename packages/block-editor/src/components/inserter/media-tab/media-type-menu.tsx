import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { settings } from '@wordpress/icons';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of the new Menu, pending WordPress/gutenberg#76135.
	Menu,
} from '@wordpress/ui';
import type { MediaType } from './types';

/**
 * Picks which type of media the tab browses: images, videos, audio or files. It sits
 * beside the search input, where the tab had its source menu.
 */
export default function MediaTypeMenu( {
	mediaTypes,
	value,
	onChange,
}: {
	mediaTypes: { value: MediaType; label: string }[];
	value: MediaType;
	onChange: ( mediaType: MediaType ) => void;
} ) {
	return (
		<Menu.Root>
			<Menu.Trigger
				render={
					<Button
						__next40pxDefaultSize
						icon={ settings }
						label={ __( 'Media type' ) }
					/>
				}
			/>
			<Menu.Popup>
				<Menu.RadioGroup
					value={ value }
					onValueChange={ ( next: MediaType ) => onChange( next ) }
				>
					{ mediaTypes.map( ( type ) => (
						<Menu.RadioItem
							key={ type.value }
							value={ type.value }
							closeOnClick
						>
							<Menu.ItemLabel>{ type.label }</Menu.ItemLabel>
						</Menu.RadioItem>
					) ) }
				</Menu.RadioGroup>
			</Menu.Popup>
		</Menu.Root>
	);
}
