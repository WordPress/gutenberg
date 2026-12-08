declare module '*.module.css' {
	const classes: { [ key: string ]: string };
	export default classes;
}

declare module '*.module.scss' {
	const classes: { [ key: string ]: string };
	export default classes;
}

declare module '*.css';
declare module '*.scss';

// Vite loads a stylesheet imported with `?inline` as a string.
declare module '*?inline' {
	const css: string;
	export default css;
}
