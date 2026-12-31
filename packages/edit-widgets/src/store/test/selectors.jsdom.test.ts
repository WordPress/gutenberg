import { describe, expect, it } from 'vitest';
import * as _selectors from '../selectors';
import type { EditWidgetsState } from '../types';

const selectors = { ..._selectors };
const { isWidgetSavingLocked } = selectors;

describe( 'selectors', () => {
	describe( 'isWidgetSavingLocked', () => {
		it( 'should return true if the post has widgetSavingLocks', () => {
			const state = {
				widgetSavingLock: { example: true },
				currentWidget: {},
				saving: {},
			};

			expect(
				isWidgetSavingLocked( state as unknown as EditWidgetsState )
			).toBe( true );
		} );

		it( 'should return false if the post has no widgetSavingLocks', () => {
			const state = {
				widgetSavingLock: {},
				currentWidget: {},
				saving: {},
			};

			expect(
				isWidgetSavingLocked( state as unknown as EditWidgetsState )
			).toBe( false );
		} );
	} );
} );
