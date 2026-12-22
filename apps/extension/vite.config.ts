import path from "node:path";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { visualizer } from "rollup-plugin-visualizer";
import { defineConfig } from "vite";
import { checker } from "vite-plugin-checker";
import webExtension, { readJsonFile } from "vite-plugin-web-extension";

import { manifestVersion } from "./scripts/manifestVersion.ts";

const here = (...parts: string[]) => path.resolve(import.meta.dirname, ...parts);

const manifest = readJsonFile(here("src/manifest.json"));

function isBuildWatchCommand() {
	return process.argv.includes("--watch") || process.argv.includes("-w");
}

function generateManifest() {
	const pkg = readJsonFile(here("package.json"));
	return {
		...manifestVersion(pkg.version),
		...manifest,
	};
}

function getWebAccessibleResourceInputs() {
	return (
		manifest.web_accessible_resources
			?.flatMap((resource) => resource.resources ?? [])
			.filter(Boolean) ?? []
	);
}

function getAdditionalInputs() {
	return [...getWebAccessibleResourceInputs(), "src/notification.html", "src/offscreen.html"];
}

export default defineConfig(({ mode }) => {
	const isDevelopment = mode === "development";
	const isAnalyze = mode === "analyze";
	const disableAutoLaunch =
		isBuildWatchCommand() && process.env.HUMID_EXTENSION_AUTO_LAUNCH !== "true";

	return {
		root: here(),
		server: {
			sourcemapIgnoreList: false,
		},
		plugins: [
			react(),
			webExtension({
				manifest: generateManifest,
				additionalInputs: getAdditionalInputs(),
				disableAutoLaunch,
			}),
			tailwindcss(),
			...(isDevelopment
				? [
						checker({
							overlay: {
								initialIsOpen: false,
							},
							typescript: true,
						}),
					]
				: []),
			...(isAnalyze
				? [
						visualizer({
							open: true,
						}),
					]
				: []),
		],
		resolve: {
			alias: {
				"@": here("src"),
				"@config": here("src/config.ts"),
				"@public": here("public"),
			},
			extensions: [".mjs", ".js", ".ts", ".jsx", ".tsx", ".json"],
			dedupe: ["react", "react-dom"],
			tsconfigPaths: true,
		},
		build: {
			target: "esnext",
			sourcemap: true,
			outDir: here("dist"),
			emptyOutDir: true,
		},
	};
});
