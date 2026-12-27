/// <reference types="vite/client" />

/* eslint-disable no-underscore-dangle */

declare module "lwk_wasm/lwk_wasm_bg.js" {
	export * from "lwk_wasm";
	export function __wbg_set_wasm(exports: WebAssembly.Exports): void;
}

declare module "smplx-wasm/smplx_wasm_bg.js" {
	export * from "smplx-wasm";
	export function __wbg_set_wasm(exports: WebAssembly.Exports): void;
}
