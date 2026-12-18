import clsx from 'clsx';
import { sprintf, _x } from '@wordpress/i18n';
import { pencil } from '@wordpress/icons';
import { useInstanceId } from '@wordpress/compose';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of IconButton, for an icon-only button without the fill of the Button variants.
	IconButton,
} from '@wordpress/ui';
import type {
	FieldValidity,
	NormalizedField,
	NormalizedFormField,
	NormalizedPanelLayout,
} from '../../../types';
import getLabelClassName from './utils/get-label-classname';
import FieldLabelContent from './field-label-content';
import getFirstValidationError from './utils/get-first-validation-error';

function SummaryValue< Item >( {
	item,
	field,
	showPlaceholderIfEmpty,
}: {
	item: Item;
	field: NormalizedField< Item >;
	showPlaceholderIfEmpty: boolean;
} ) {
	if ( ! showPlaceholderIfEmpty || ! field.placeholder ) {
		return <field.render item={ item } field={ field } />;
	}

	const placeholder = (
		<span className="dataforms-layouts-panel__field-placeholder">
			{ field.placeholder }
		</span>
	);

	// The same notion of empty as the `required` validator.
	if ( [ undefined, null, '' ].includes( field.getValue( { item } ) ) ) {
		return placeholder;
	}

	// A value can still render nothing, like an id matching no record, which
	// the field may only learn after fetching it. The placeholder follows the
	// render output, and the styles show it only when that output is empty.
	return (
		<>
			<span className="dataforms-layouts-panel__field-value">
				<field.render item={ item } field={ field } />
			</span>
			{ placeholder }
		</>
	);
}

export default function SummaryButton< Item >( {
	data,
	field,
	fieldLabel,
	summaryFields,
	validity,
	touched,
	disabled,
	isOpen,
	onClick,
}: {
	data: Item;
	field: NormalizedFormField;
	fieldLabel?: string;
	summaryFields: NormalizedField< Item >[];
	validity?: FieldValidity;
	touched: boolean;
	disabled?: boolean;
	isOpen: boolean;
	onClick: () => void;
} ) {
	const { labelPosition, editVisibility, showPlaceholderIfEmpty } =
		field.layout as NormalizedPanelLayout;
	const errorMessage = getFirstValidationError( validity );
	const showError = touched && !! errorMessage;
	const labelClassName = getLabelClassName( labelPosition, showError );

	const className = clsx(
		'dataforms-layouts-panel__field-trigger',
		`dataforms-layouts-panel__field-trigger--label-${ labelPosition }`,
		{
			'is-disabled': disabled,
			'dataforms-layouts-panel__field-trigger--edit-always':
				editVisibility === 'always',
		}
	);

	const controlId = useInstanceId(
		SummaryButton,
		'dataforms-layouts-panel__field-control'
	);
	const errorId = `${ controlId }-error`;

	const ariaLabel = showError
		? sprintf(
				// translators: %s: Field name.
				_x( 'Edit %s (has errors)', 'field' ),
				fieldLabel || ''
			)
		: sprintf(
				// translators: %s: Field name.
				_x( 'Edit %s', 'field' ),
				fieldLabel || ''
			);

	return (
		<div className={ className }>
			{ labelPosition !== 'none' && (
				<span className={ labelClassName }>
					<FieldLabelContent
						showError={ showError }
						errorMessage={ errorMessage }
						fieldLabel={ fieldLabel }
						errorId={ errorId }
					/>
				</span>
			) }
			{ labelPosition === 'none' && showError && (
				<FieldLabelContent
					showError
					errorMessage={ errorMessage }
					errorId={ errorId }
				/>
			) }
			<span
				id={ `${ controlId }` }
				className="dataforms-layouts-panel__field-control"
			>
				{ summaryFields.length > 1 ? (
					<span
						style={ {
							display: 'flex',
							flexDirection: 'column',
							alignItems: 'flex-start',
							width: '100%',
							gap: '2px',
						} }
					>
						{ summaryFields.map( ( summaryField ) => (
							<span
								key={ summaryField.id }
								style={ { width: '100%' } }
							>
								<SummaryValue
									item={ data }
									field={ summaryField }
									showPlaceholderIfEmpty={
										showPlaceholderIfEmpty
									}
								/>
							</span>
						) ) }
					</span>
				) : (
					summaryFields.map( ( summaryField ) => (
						<SummaryValue
							key={ summaryField.id }
							item={ data }
							field={ summaryField }
							showPlaceholderIfEmpty={ showPlaceholderIfEmpty }
						/>
					) )
				) }
			</span>
			{ ! disabled && (
				<IconButton
					className="dataforms-layouts-panel__field-trigger-icon"
					label={ ariaLabel }
					icon={ pencil }
					// Unstyled, so that hovering the row, which is the button's
					// hit area, does not fill the button. The row's own hover
					// styles give pointer users their feedback.
					variant="unstyled"
					aria-expanded={ isOpen }
					aria-haspopup="dialog"
					aria-describedby={
						showError ? `${ controlId } ${ errorId }` : controlId
					}
					onClick={ onClick }
				/>
			) }
		</div>
	);
}
