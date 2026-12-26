/**
 * Inline styles that show a custom gradient as the separator line.
 *
 * @param gradient CSS gradient value.
 * @return Styles that paint the gradient under a transparent border.
 */
export function getGradientLineStyles( gradient: string ) {
	return {
		backgroundImage: gradient,
		borderColor: 'transparent',
	};
}
