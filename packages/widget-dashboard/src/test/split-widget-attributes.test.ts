import { describe, expect, it } from 'vitest';
import type { WidgetType } from '@wordpress/widget-primitives';
import { splitWidgetAttributes } from '../utils/split-widget-attributes';

function typeWith( attributes: WidgetType[ 'attributes' ] ): WidgetType {
	return {
		apiVersion: 1,
		name: 'test/type',
		title: 'Type',
		renderModule: 'module',
		attributes,
	};
}

const metric = { id: 'metric', type: 'text', relevance: 'high' } as const;
const period = { id: 'period', type: 'text', relevance: 'high' } as const;
const format = { id: 'format', type: 'text', relevance: 'medium' } as const;
const note = { id: 'note', type: 'text', relevance: 'low' } as const;
const label = { id: 'label', type: 'text' } as const;

describe( 'splitWidgetAttributes', () => {
	it( 'routes high relevance inline and medium relevance to the dropdown, in declaration order', () => {
		const split = splitWidgetAttributes(
			typeWith( [ format, metric, label, period ] )
		);

		expect( split.inline ).toStrictEqual( [ metric, period ] );
		expect( split.dropdown ).toStrictEqual( [ format ] );
	} );

	it( 'reports the attributes only the settings surface shows', () => {
		expect(
			splitWidgetAttributes( typeWith( [ metric, format ] ) )
				.hasSettingsOnly
		).toBe( false );
		expect(
			splitWidgetAttributes( typeWith( [ metric, note ] ) )
				.hasSettingsOnly
		).toBe( true );
		expect(
			splitWidgetAttributes( typeWith( [ format, label ] ) )
				.hasSettingsOnly
		).toBe( true );
	} );

	it( 'splits nothing for a type without attributes', () => {
		expect( splitWidgetAttributes( typeWith( undefined ) ) ).toStrictEqual(
			{
				inline: [],
				dropdown: [],
				hasSettingsOnly: false,
			}
		);
		expect( splitWidgetAttributes() ).toStrictEqual( {
			inline: [],
			dropdown: [],
			hasSettingsOnly: false,
		} );
	} );
} );
