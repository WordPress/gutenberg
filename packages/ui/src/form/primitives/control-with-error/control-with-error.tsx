import { mergeProps, useRender } from '@base-ui/react';
import { __, sprintf } from '@wordpress/i18n';
import {
	cloneElement,
	createInterpolateElement,
	forwardRef,
	useEffect,
	useId,
	useRef,
	useState,
} from '@wordpress/element';
import type { ControlWithErrorProps, ValidityTarget } from './types';
import { Stack } from '../../../stack';
import { ValidityIndicator } from '../validity-indicator';

const DEFAULT_RENDER = ( props: React.ComponentProps< typeof Stack > ) => (
	<Stack { ...props } direction="column" gap="sm" />
);

function appendRequiredIndicator(
	label: React.ReactNode,
	required: boolean | undefined,
	markWhenOptional: boolean | undefined
) {
	let format;
	if ( required && ! markWhenOptional ) {
		/* translators: %s: Field label. */
		format = __( '%s (Required)' );
	} else if ( ! required && markWhenOptional ) {
		/* translators: %s: Field label. */
		format = __( '%s (Optional)' );
	}

	if ( ! format ) {
		return label;
	}

	if ( typeof label === 'string' ) {
		return sprintf( format, label );
	}

	// Translators can still move a label that is an element, which
	// `createInterpolateElement()` puts in place of the `<Label />` tag.
	return createInterpolateElement( sprintf( format, '<Label />' ), {
		Label: <>{ label }</>,
	} );
}

const VALIDITY_VISIBLE_ATTRIBUTE = 'data-validity-visible';

type Validity = NonNullable< ControlWithErrorProps[ 'customValidity' ] >;

function getValidity(
	customValidity: ControlWithErrorProps[ 'customValidity' ],
	validityTarget: ValidityTarget | null | undefined
): Validity | undefined {
	if ( customValidity?.type === 'validating' ) {
		return customValidity;
	}
	if ( validityTarget?.validationMessage ) {
		return { type: 'invalid', message: validityTarget.validationMessage };
	}
	return customValidity?.type === 'valid' ? customValidity : undefined;
}

function isSameValidity( a?: Validity, b?: Validity ) {
	return a?.type === b?.type && a?.message === b?.message;
}

/**
 * A wrapper that adds inline validation feedback to a form control, based on
 * the native Constraint Validation API.
 *
 * The wrapped control is cloned with `label` and `required` props, and the
 * validity state is read from the element returned by `getValidityTarget`.
 * The validation message describes the element returned by
 * `getInteractiveTarget`, or the validity target by default.
 *
 * Validation messages become visible once the control has been touched, when
 * the enclosing form is submitted, or when an `invalid` event is dispatched on
 * the validity target. A blur counts as a touch unless it leaves a required
 * control empty, so tabbing or clicking through a form doesn't report missing
 * values before the user has entered anything.
 */
export const ControlWithError = forwardRef<
	HTMLDivElement,
	ControlWithErrorProps
>( function UnforwardedControlWithError(
	{
		required,
		markWhenOptional,
		customValidity,
		getValidityTarget,
		getInteractiveTarget,
		children,
		render = DEFAULT_RENDER,
		...restProps
	},
	forwardedRef
) {
	const [ validity, setValidity ] = useState< Validity | undefined >();
	const [ showMessage, setShowMessage ] = useState( false );
	const [ isTouched, setIsTouched ] = useState( false );

	const wrapperRef = useRef< HTMLDivElement >( null );

	// Ensure that error messages are visible when an `invalid` event is triggered,
	// e.g. when a form is submitted or reportValidity() is called.
	useEffect( () => {
		const validityTarget = getValidityTarget();
		const handler = () => {
			// Re-read the message: the target's validity may have changed
			// since it was last sampled, without a re-render in between.
			// While async validation is pending, keep its indicator instead
			// of showing a message its result may supersede.
			if ( customValidity?.type !== 'validating' ) {
				setValidity( getValidity( customValidity, validityTarget ) );
			}
			setShowMessage( true );
			validityTarget?.setAttribute( VALIDITY_VISIBLE_ATTRIBUTE, '' );
		};

		validityTarget?.addEventListener( 'invalid', handler );
		return () => validityTarget?.removeEventListener( 'invalid', handler );
	}, [ customValidity, getValidityTarget ] );

	// Suppress the native error popover, while keeping the focus behavior intact.
	useEffect( () => {
		const validityTarget = getValidityTarget();

		const suppressNativePopover = ( event: Event ) => {
			event.preventDefault();

			// Only trusted `invalid` events (a form submission or a
			// `reportValidity()` call) mirror the native focus behavior.
			// Consumers may dispatch a synthetic `invalid` event to reveal
			// this control's error message without disturbing the user's
			// place in the form, so it must not move focus.
			if ( ! event.isTrusted ) {
				return;
			}

			const target = event.target as ValidityTarget;
			const firstErrorInForm = Array.from(
				target.form?.elements ?? []
			).find( ( el ) => ! ( el as ValidityTarget ).validity.valid );

			if ( ! target.form || firstErrorInForm === target ) {
				target.focus();
			}
		};

		// Radio inputs need special handling because all radio inputs with the
		// same `name` will be marked as invalid. Without this handling, the last radio option
		// will be focused with an unsuppressed native popover.
		const radioSiblings =
			validityTarget?.type === 'radio' && validityTarget?.name
				? Array.from(
						wrapperRef.current?.querySelectorAll< HTMLInputElement >(
							`input[type="radio"][name="${ validityTarget?.name }"]`
						) ?? []
					).filter( ( sibling ) => sibling !== validityTarget )
				: [];

		validityTarget?.addEventListener( 'invalid', suppressNativePopover );
		radioSiblings.forEach( ( sibling ) =>
			sibling.addEventListener( 'invalid', suppressNativePopover )
		);

		return () => {
			validityTarget?.removeEventListener(
				'invalid',
				suppressNativePopover
			);
			radioSiblings.forEach( ( sibling ) =>
				sibling.removeEventListener( 'invalid', suppressNativePopover )
			);
		};
	}, [ getValidityTarget ] );

	// Re-read the native validity after every render, since the target's value
	// and constraints can change without a prop change here. Only set state
	// when the result differs, or each render schedules another.
	// eslint-disable-next-line react-hooks/exhaustive-deps
	useEffect( () => {
		const validityTarget = getValidityTarget();
		validityTarget?.setCustomValidity(
			customValidity?.type === 'invalid'
				? ( customValidity.message ?? '' )
				: ''
		);

		const nextValidity = getValidity( customValidity, validityTarget );
		if ( ! isSameValidity( nextValidity, validity ) ) {
			setValidity( nextValidity );
		}
	} );

	// Show messages if field has been touched (see `onBlur`),
	// or validation has been triggered by the consumer/user.
	useEffect( (): ReturnType< React.EffectCallback > => {
		if ( ! isTouched || showMessage ) {
			return;
		}

		if ( customValidity?.type === 'validating' ) {
			// Don't show validating indicators for quick calls that take less than 1 sec.
			const timer = setTimeout( () => {
				setShowMessage( true );
			}, 1000 );

			return () => clearTimeout( timer );
		}

		setShowMessage( true );
	}, [ isTouched, customValidity?.type, showMessage ] );

	// Mark blurred fields as touched, and re-read the native validity once
	// the control has settled.
	const onBlur = ( event: React.FocusEvent< HTMLDivElement > ) => {
		// Only consider "blurred from the component" if focus has fully left the wrapping div.
		// This prevents unnecessary blurs from components with multiple focusable elements.
		if (
			event.relatedTarget &&
			event.currentTarget.contains( event.relatedTarget )
		) {
			return;
		}

		const validityTarget = getValidityTarget();
		const targetValidity = validityTarget?.validity;
		// A number or date input with unparseable text also reports
		// `valueMissing`, but the user has entered something.
		const isLeftEmpty =
			targetValidity?.valueMissing && ! targetValidity.badInput;

		if ( ! isTouched && ! isLeftEmpty ) {
			setIsTouched( true );
			validityTarget?.setAttribute( VALIDITY_VISIBLE_ATTRIBUTE, '' );
		}

		// A control that commits an adjusted value on blur (e.g. a number
		// control clamping to its `min`) can take a few more commits to settle
		// while its controlled value catches up with the parent, so a message
		// sampled in the render triggered by this event may be stale. Re-read
		// it once React has flushed the blur's work.
		const isValidating = customValidity?.type === 'validating';
		window.queueMicrotask( () => {
			if ( ! isValidating ) {
				setValidity( getValidity( customValidity, validityTarget ) );
			}
		} );
	};

	const messageId = useId();

	const message = validity ? (
		<ValidityIndicator
			id={ messageId }
			type={ validity.type }
			message={ validity.message }
		/>
	) : null;

	const visibleMessage = showMessage ? message : null;

	// Imperatively manage `aria-describedby` on the element users interact
	// with, so we merge with any value the child control sets internally (e.g.
	// from a `help` prop), rather than competing with it at the props level.
	useEffect( () => {
		const target = getInteractiveTarget
			? getInteractiveTarget()
			: getValidityTarget();
		if ( ! target ) {
			return;
		}

		function setDescribedBy( el: Element, shouldAdd: boolean ) {
			const ids = ( el.getAttribute( 'aria-describedby' ) ?? '' )
				.split( ' ' )
				.filter( ( id ) => id && id !== messageId );

			if ( shouldAdd ) {
				ids.push( messageId );
			}

			if ( ids.length ) {
				el.setAttribute( 'aria-describedby', ids.join( ' ' ) );
			} else {
				el.removeAttribute( 'aria-describedby' );
			}
		}

		setDescribedBy( target, !! visibleMessage );

		return () => setDescribedBy( target, false );
	}, [ visibleMessage, messageId, getValidityTarget, getInteractiveTarget ] );

	return useRender( {
		render,
		ref: [ forwardedRef, wrapperRef ],
		props: mergeProps< 'div' >( restProps, {
			onBlur,
			children: (
				<>
					{ cloneElement( children, {
						label: appendRequiredIndicator(
							children.props.label,
							required,
							markWhenOptional
						),
						required,
					} ) }
					{ visibleMessage }
				</>
			),
		} ),
	} );
} );
