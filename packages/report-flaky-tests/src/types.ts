import type { TestResult } from '@playwright/test/reporter';

export type FlakyTestResult = {
	version: number;
	runner: '@playwright/test';
	title: string;
	path: string;
	results: TestResult[];
};

export type ReportedFlakyTest = {
	testTitle: string;
	testPath: string;
	failedTimes: number;
	errorMessage?: string;
};
