import {
	useCallback,
	useRef,
	useLayoutEffect,
	useReducer,
} from '@wordpress/element';
import type { RefObject } from 'react';
import { useRefEffect } from '@wordpress/compose';
import { useRegistry } from '@wordpress/data';
import deprecated from '@wordpress/deprecated';
import { create, RichTextData } from '../create';
import { apply, getDomPosition } from '../to-dom';
import { toHTMLString } from '../to-html-string';
import { removeFormat } from '../remove-format';
import { setDefaultStyle } from './default-style';
import { useBoundaryStyle } from './use-boundary-style';
import { addField, useEventListenerProps } from './event-listeners';
import { useFormatTypes } from './use-format-types';
import type {
	ApplyRecordOptions,
	RichTextBaseProps,
	RichTextChangeMeta,
	RichTextProps,
	RichTextRecord,
} from './types';

// A symbol, so the function stays private if the hook becomes public.
export const getDomPositionKey = Symbol( 'getDomPosition' );

/**
 * Whether a selection may be set into the element: it (or an editing host
 * around it) has focus. Otherwise the focus handler sets the selection once
 * focus arrives.
 *
 * @param {HTMLElement} element The editable element.
 *
 * @return {boolean} Whether the element has focus.
 */
function hasFocus( element: HTMLElement ) {
	const { activeElement } = element.ownerDocument;
	return (
		activeElement === element ||
		( ( activeElement as HTMLElement | null )?.contentEditable === 'true' &&
			activeElement!.contains( element ) )
	);
}

function useRichTextBase( {
	value = '',
	selectionStart,
	selectionEnd,
	placeholder,
	onSelectionChange,
	preserveWhiteSpace,
	onChange,
	__unstableDisableFormats: disableFormats,
	__unstableDependencies = [],
	__unstableAfterParse,
	__unstableBeforeSerialize,
	__unstableAddInvisibleFormats,
}: RichTextBaseProps ) {
	const isSelected =
		selectionStart !== undefined && selectionEnd !== undefined;
	const registry = useRegistry();
	const [ renderKey, forceRender ] = useReducer( () => ( {} ), undefined );
	const ref = useRef< HTMLElement >( undefined );

	function createRecord() {
		const {
			ownerDocument: { defaultView },
		} = ref.current!;
		const selection = defaultView!.getSelection()!;
		const range =
			selection.rangeCount > 0 ? selection.getRangeAt( 0 ) : null;

		return create( {
			element: ref.current,
			range,
			__unstableIsEditableTree: true,
		} );
	}

	function applyRecord(
		newRecord: RichTextRecord,
		{ domOnly }: ApplyRecordOptions = {}
	) {
		apply( {
			value: newRecord,
			current: ref.current!,
			prepareEditableTree: __unstableAddInvisibleFormats,
			__unstableDomOnly: domOnly,
			placeholder,
		} );
	}

	// Internal values are updated synchronously, unlike props and state.
	const _valueRef = useRef( value );
	const recordRef = useRef< RichTextRecord >( undefined );
	// The value and record before the edits sent out since the last render.
	const beforeEditRef = useRef< {
		value: typeof value;
		record: RichTextRecord;
	} >( undefined );

	function setRecordFromProps() {
		const activeFormats = recordRef.current?.activeFormats;
		_valueRef.current = value;
		let parsed = value;
		if ( ! ( parsed instanceof RichTextData ) ) {
			parsed = parsed
				? RichTextData.fromHTMLString( parsed )
				: RichTextData.empty();
		}
		// To do: make rich text internally work with RichTextData.
		recordRef.current = {
			text: parsed.text,
			formats: parsed.formats,
			replacements: parsed.replacements,
			activeFormats,
		};
		if ( disableFormats ) {
			recordRef.current.formats = Array( value.length );
			recordRef.current.replacements = Array( value.length );
		}
		if ( __unstableAfterParse ) {
			recordRef.current.formats = __unstableAfterParse(
				recordRef.current
			);
		}
		recordRef.current.start = selectionStart;
		recordRef.current.end = selectionEnd;
	}

	if ( ! recordRef.current ) {
		setRecordFromProps();
	} else if (
		selectionStart !== recordRef.current.start ||
		selectionEnd !== recordRef.current.end
	) {
		recordRef.current = {
			...recordRef.current,
			start: selectionStart,
			end: selectionEnd,
			activeFormats: undefined,
		};
	}

	// The selection the element last sent out, so it can be told apart from
	// one set from outside. Forgotten once compared: the same positions can
	// come back from outside later, after the selection moved elsewhere.
	const sentSelectionRef = useRef< ( number | undefined )[] >( [] );

	function sendSelection( start?: number, end?: number ) {
		sentSelectionRef.current = [ start, end ];
		onSelectionChange( start, end );
	}

	/**
	 * Sync the value to global state. The node tree and selection will also be
	 * updated if differences are found.
	 *
	 * @param {Object} newRecord The record to sync and apply.
	 */
	function handleChange( newRecord: RichTextRecord ) {
		beforeEditRef.current ??= {
			value: _valueRef.current,
			record: recordRef.current!,
		};
		recordRef.current = newRecord;
		applyRecord( newRecord );

		if ( disableFormats ) {
			_valueRef.current = newRecord.text;
		} else {
			const newFormats = __unstableBeforeSerialize
				? __unstableBeforeSerialize( newRecord )
				: newRecord.formats;
			newRecord = { ...newRecord, formats: newFormats };
			if ( typeof value === 'string' ) {
				_valueRef.current = toHTMLString( {
					value: newRecord,
					preserveWhiteSpace,
				} );
			} else {
				_valueRef.current = new RichTextData( newRecord );
			}
		}

		const { start, end, formats, text } = recordRef.current!;

		// Selection must be updated first, so it is recorded in history when
		// the content change happens.
		// We batch both calls to only attempt to rerender once.
		registry.batch( () => {
			sendSelection( start, end );
			onChange( _valueRef.current, {
				__unstableFormats: formats,
				__unstableText: text,
			} );
		} );
		forceRender();
	}

	// Apply a value set from outside. This also runs after an edit, which may
	// not be kept: the value then stays the same or becomes another one.
	useLayoutEffect( () => {
		const beforeEdit = beforeEditRef.current;
		beforeEditRef.current = undefined;

		if ( value === _valueRef.current ) {
			return;
		}

		const isRefused = beforeEdit && value === beforeEdit.value;

		// Put back what was there before a refused edit: parsing the value
		// again would lose plain text that looks like HTML.
		if ( isRefused ) {
			_valueRef.current = value;
			recordRef.current = {
				...beforeEdit.record,
				start: selectionStart,
				end: selectionEnd,
			};
		} else {
			setRecordFromProps();
		}

		if ( beforeEdit && isSelected ) {
			const record = recordRef.current!;
			const { length } = record.text;
			// A refused edit also leaves the selection where it was.
			const { start = length, end = start } = isRefused
				? beforeEdit.record
				: record;
			record.start = Math.min( start, length );
			record.end = Math.min( end, length );
			if (
				record.start !== selectionStart ||
				record.end !== selectionEnd
			) {
				sendSelection( record.start, record.end );
			}
		}

		applyRecord( recordRef.current!, {
			domOnly: ! hasFocus( ref.current! ),
		} );
		forceRender();
	}, [ value, renderKey ] );

	// Apply a selection set from outside.
	useLayoutEffect( () => {
		const [ sentStart, sentEnd ] = sentSelectionRef.current;
		sentSelectionRef.current = [];

		if (
			isSelected &&
			( selectionStart !== sentStart || selectionEnd !== sentEnd ) &&
			hasFocus( ref.current! )
		) {
			applyRecord( recordRef.current! );
		} else if (
			recordRef.current!.start === undefined &&
			ref.current!.querySelector( '[data-rich-text-format-boundary]' )
		) {
			// The editing host may be an ancestor that keeps focus, so the
			// boundary would remain visible.
			applyRecord( recordRef.current! );
		}
	}, [ selectionStart, selectionEnd, isSelected ] );

	useBoundaryStyle( {
		record: recordRef as RefObject< RichTextRecord >,
		ref,
	} );
	const eventListenerProps = useEventListenerProps( {
		record: recordRef as RefObject< RichTextRecord >,
		handleChange,
		applyRecord,
		createRecord,
		isSelected,
		onSelectionChange: sendSelection,
		forceRender,
	} );
	// One ref for all a field needs on mount: each hook costs every field.
	const richTextRef = useRefEffect(
		( element: HTMLElement ) => {
			ref.current = element;
			setDefaultStyle( element );
			const removeField = addField( element, eventListenerProps );
			setRecordFromProps();
			applyRecord( recordRef.current!, {
				domOnly: ! hasFocus( element ),
			} );
			return removeField;
		},
		[ placeholder, ...__unstableDependencies ]
	);

	return {
		value: recordRef.current!,
		// A function to get the most recent value so event handlers in
		// useRichText implementations have access to it. For example when
		// listening to input events, we internally update the state, but this
		// state is not yet available to the input event handler because React
		// may re-render asynchronously.
		getValue: () => recordRef.current!,
		onChange: handleChange,
		ref: richTextRef,
		// The DOM position of an offset in the value, for a selection set
		// from outside the element.
		[ getDomPositionKey ]: useCallback(
			( offset: number ) =>
				getDomPosition( {
					value: recordRef.current!,
					offset: Math.min( offset, recordRef.current!.text.length ),
					element: ref.current!,
					prepareEditableTree: __unstableAddInvisibleFormats,
					placeholder,
				} ),
			[ __unstableAddInvisibleFormats, placeholder ]
		),
	};
}

export function useRichText<
	V extends string | RichTextData = string | RichTextData,
>( {
	allowedFormats,
	withoutInteractiveFormatting,
	onChange,
	__unstableDependencies = [],
	__unstableFormatTypeHandlerContext,
	...props
}: RichTextProps< V > ) {
	const {
		formatTypes,
		prepareHandlers,
		valueHandlers,
		changeHandlers,
		dependencies,
	} = useFormatTypes( {
		allowedFormats,
		withoutInteractiveFormatting,
		__unstableFormatTypeHandlerContext,
	} );

	function addEditorOnlyFormats( record: RichTextRecord ) {
		return valueHandlers.reduce(
			( accumulator, fn ) => fn( accumulator, record.text ),
			record.formats
		);
	}

	function removeEditorOnlyFormats( record: RichTextRecord ) {
		formatTypes.forEach( ( formatType ) => {
			if ( formatType.__experimentalCreatePrepareEditableTree ) {
				record = removeFormat(
					record,
					formatType.name,
					0,
					record.text.length
				);
			}
		} );
		return record.formats;
	}

	function addInvisibleFormats( record: RichTextRecord ) {
		return prepareHandlers.reduce(
			( accumulator, fn ) => fn( accumulator, record.text ),
			record.formats
		);
	}

	const result = useRichTextBase( {
		...props,
		onChange(
			value: string | RichTextData,
			{ __unstableFormats, __unstableText }: RichTextChangeMeta
		) {
			onChange( value as V | string, {
				__unstableFormats,
				__unstableText,
			} );
			Object.values( changeHandlers ).forEach( ( changeHandler ) => {
				changeHandler( __unstableFormats, __unstableText );
			} );
		},
		__unstableDependencies: [ ...dependencies, ...__unstableDependencies ],
		__unstableAfterParse: addEditorOnlyFormats,
		__unstableBeforeSerialize: removeEditorOnlyFormats,
		__unstableAddInvisibleFormats: addInvisibleFormats,
	} );

	return { ...result, formatTypes };
}

export function useDeprecatedRichText<
	V extends string | RichTextData = string | RichTextData,
>( props: RichTextBaseProps< V > ) {
	deprecated( '`__unstableUseRichText` hook', {
		since: '7.0',
	} );
	return useRichTextBase( props as RichTextBaseProps );
}
