import { __ } from '@wordpress/i18n';
import { useState, useEffect } from '@wordpress/element';
import {
	insert,
	insertObject,
	slice,
	getTextContent,
	useAnchor,
} from '@wordpress/rich-text';
import type { RichTextValue } from '@wordpress/rich-text';
import { RichTextToolbarButton } from '@wordpress/block-editor';
import { Popover as WCPopover } from '@wordpress/components';
import { escapeHTML } from '@wordpress/escape-html';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	ValidatedInputControl,
	Link,
} from '@wordpress/ui';
import { math as icon } from '@wordpress/icons';
import type { FormatEditProps } from '../types';

interface InlineMathUIProps {
	value: RichTextValue;
	onChange: ( value: RichTextValue ) => void;
	activeObjectAttributes: Record< string, string >;
	contentRef: React.RefObject< HTMLElement >;
	/**
	 * Resolves once `@wordpress/latex-to-mathml` has loaded; undefined until then.
	 */
	latexToMathML?: (
		latex: string,
		options?: { displayMode?: boolean }
	) => string;
}

const name = 'core/math';
const title = __( 'Math' );

/**
 * Returns the inner HTML of a math object whose LaTeX could not be rendered,
 * because it is invalid or the converter has not loaded yet.
 *
 * An object without inner HTML is dropped when the content is saved, and its
 * LaTeX source with it. Keep the source instead, so it can be corrected later:
 * in an `<mtext>`, so browsers display it as text, and in an annotation, like
 * the MathML of a rendered formula. Browsers don't display an annotation on
 * its own.
 *
 * @param latex The LaTeX source.
 * @return The inner HTML, or an empty string when there is no source.
 */
function getUnrenderedMathHTML( latex: string ) {
	if ( ! latex ) {
		return '';
	}

	const source = escapeHTML( latex );

	return `<semantics><mtext>${ source }</mtext><annotation encoding="application/x-tex">${ source }</annotation></semantics>`;
}

function InlineUI( {
	value,
	onChange,
	activeObjectAttributes,
	contentRef,
	latexToMathML,
}: InlineMathUIProps ) {
	const [ latex, setLatex ] = useState(
		activeObjectAttributes[ 'data-latex' ] || ''
	);
	const [ error, setError ] = useState< string | null >( null );

	const popoverAnchor = useAnchor( {
		// eslint-disable-next-line react-hooks/refs
		editableContentElement: contentRef.current,
		settings: math,
	} );

	// Update the math object in real-time as the user types
	const handleLatexChange = ( newLatex: string ) => {
		setLatex( newLatex );

		let mathML = '';
		if ( newLatex && latexToMathML ) {
			try {
				mathML = latexToMathML( newLatex, { displayMode: false } );
				setError( null );
			} catch ( err ) {
				setError(
					err instanceof Error
						? err.message
						: __( 'Could not parse the LaTeX math syntax.' )
				);
			}
		} else {
			setError( null );
		}

		if ( value.start === undefined ) {
			return;
		}

		const newReplacements = value.replacements.slice();
		newReplacements[ value.start ] = {
			type: name,
			attributes: {
				'data-latex': newLatex,
			},
			innerHTML: mathML || getUnrenderedMathHTML( newLatex ),
		};

		onChange( {
			...value,
			replacements: newReplacements,
		} );
	};

	return (
		<WCPopover
			placement="bottom-start"
			offset={ 8 }
			focusOnMount={ false }
			anchor={ popoverAnchor }
			className="block-editor-format-toolbar__math-popover"
		>
			<form
				style={ { minWidth: '300px', padding: '16px' } }
				onSubmit={ ( event ) => event.preventDefault() }
			>
				<ValidatedInputControl
					label={ __( 'LaTeX math syntax' ) }
					value={ latex }
					customValidity={
						error ? { type: 'invalid', message: error } : undefined
					}
					onValueChange={ handleLatexChange }
					placeholder={ __( 'e.g., x^2, \\frac{a}{b}, \\sqrt{x}' ) }
					autoComplete="off"
					className="block-editor-format-toolbar__math-input"
				/>
				<Link
					openInNewTab
					className="block-editor-format-toolbar__math-learn-more"
					href={ __(
						'https://wordpress.org/documentation/article/math-block/'
					) }
				>
					{ __( 'Learn more about LaTeX syntax' ) }
				</Link>
			</form>
		</WCPopover>
	);
}

function Edit( {
	value,
	onChange,
	onFocus,
	isObjectActive,
	activeObjectAttributes,
	contentRef,
}: FormatEditProps ) {
	const [ latexToMathML, setLatexToMathML ] =
		useState<
			( latex: string, options?: { displayMode?: boolean } ) => string
		>();

	useEffect( () => {
		import( '@wordpress/latex-to-mathml' ).then( ( module ) => {
			setLatexToMathML( () => module.default );
		} );
	}, [] );

	function onClick() {
		let newValue;

		if ( isObjectActive ) {
			// Revert the active math object to its LaTeX source so clicking
			// the button toggles back to the exact text it was created from.
			// Keep the restored text selected so it can be edited or
			// re-marked right away.
			const latex = activeObjectAttributes[ 'data-latex' ] || '';
			newValue = insert( value, latex );
			newValue.start = newValue.end - latex.length;
		} else {
			// If there's a selection, seed the format with it so you can type
			// LaTeX inline and then mark it as math.
			const selectedText = getTextContent( slice( value ) );
			let innerHTML = '';
			if ( selectedText && latexToMathML ) {
				try {
					innerHTML = latexToMathML( selectedText, {
						displayMode: false,
					} );
				} catch {
					// Leave unrendered; the popover opens with the text
					// prefilled so the expression can be corrected.
				}
			}
			newValue = insertObject( value, {
				type: name,
				attributes: { 'data-latex': selectedText },
				innerHTML: innerHTML || getUnrenderedMathHTML( selectedText ),
			} );
			newValue.start = newValue.end - 1;
		}

		onChange( newValue );
		onFocus();
	}

	return (
		<>
			<RichTextToolbarButton
				name="math"
				icon={ icon }
				title={ title }
				onClick={ onClick }
				isActive={ isObjectActive }
			/>
			{ isObjectActive && (
				<InlineUI
					value={ value }
					onChange={ onChange }
					activeObjectAttributes={ activeObjectAttributes }
					contentRef={ contentRef }
					latexToMathML={ latexToMathML }
				/>
			) }
		</>
	);
}

export const math = {
	name,
	title,
	tagName: 'math',
	className: null,
	attributes: {
		'data-latex': 'data-latex',
	},
	contentEditable: false,
	edit: Edit,
};
