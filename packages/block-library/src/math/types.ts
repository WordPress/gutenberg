declare module 'react' {
	namespace JSX {
		interface IntrinsicElements {
			math: React.DetailedHTMLProps<
				React.HTMLAttributes< MathMLElement >,
				MathMLElement
			> & {
				display?: string;
			};
			semantics: React.DetailedHTMLProps<
				React.HTMLAttributes< MathMLElement >,
				MathMLElement
			>;
			annotation: React.DetailedHTMLProps<
				React.HTMLAttributes< MathMLElement >,
				MathMLElement
			> & {
				encoding?: string;
			};
		}
	}
}

export interface MathAttributes extends Record< string, unknown > {
	latex?: string;
	mathML?: string;
}

export type LatexToMathML = (
	latex: string,
	options?: { displayMode?: boolean }
) => string;
