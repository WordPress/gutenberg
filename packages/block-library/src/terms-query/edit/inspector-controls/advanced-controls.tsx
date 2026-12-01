import { __ } from '@wordpress/i18n';
import {
	InspectorControls,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { unlock } from '../../../lock-unlock';
import type { AdvancedControlsProps } from '../../types';

const { HTMLElementControl } = unlock( blockEditorPrivateApis );

export default function AdvancedControls( {
	TagName,
	setAttributes,
	clientId,
}: AdvancedControlsProps ) {
	return (
		<InspectorControls group="advanced">
			<HTMLElementControl
				tagName={ TagName }
				onChange={ ( value: string ) =>
					setAttributes( { tagName: value } )
				}
				clientId={ clientId }
				options={ [
					{ label: __( 'Default (<div>)' ), value: 'div' },
					{ label: '<main>', value: 'main' },
					{ label: '<section>', value: 'section' },
					{ label: '<aside>', value: 'aside' },
				] }
			/>
		</InspectorControls>
	);
}
