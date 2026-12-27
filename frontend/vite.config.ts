import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter({ fallback: 'index.html' })
		})
	],
	server: { proxy: { '/api': 'http://localhost:8420' }, port: 5420, strictPort: true },
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: [
						'src/routes/**/*.test.ts',
						'src/lib/ui/**/*.test.ts',
						'src/lib/ActivityChart.test.ts',
						'src/lib/ActivityMap.test.ts'
					]
				}
			},
			{
				extends: './vite.config.ts',
				resolve: { conditions: ['browser'] },
				test: {
					name: 'client',
					environment: 'happy-dom',
					setupFiles: ['src/test-setup.ts'],
					include: [
						'src/routes/**/*.test.ts',
						'src/lib/ui/**/*.test.ts',
						'src/lib/ActivityChart.test.ts',
						'src/lib/ActivityMap.test.ts'
					]
				}
			}
		]
	}
});
