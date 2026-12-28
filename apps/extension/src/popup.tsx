import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";

import "./popup.css";
import { initPegasusTransport } from "@webext-pegasus/transport/popup";
import React from "react";
import { createRoot } from "react-dom/client";

import { AppErrorBoundary } from "@/common/AppErrorBoundary";
import { ConfirmProvider } from "@/common/Confirmation";
import { initGlobalErrorReporting } from "@/core/report";
import { prepareSurface } from "@/helpers/surface";
import { followSystemTheme } from "@/helpers/theme";
import { router } from "@/routes/router";
import { authStore } from "@/store/auth";

initPegasusTransport();
initGlobalErrorReporting();
followSystemTheme();

const queryClient = new QueryClient();
const rootElement = document.getElementById("root");

if (!rootElement) {
	throw new Error("Popup root element was not found");
}

const root = createRoot(rootElement);

async function bootstrapPopup() {
	await Promise.all([authStore.ready(), prepareSurface()]);

	root.render(
		<React.StrictMode>
			<Popup />
		</React.StrictMode>,
	);
}

void bootstrapPopup();

function Popup() {
	return (
		<AppErrorBoundary>
			<QueryClientProvider client={queryClient}>
				<ConfirmProvider>
					<PopupContent />
				</ConfirmProvider>
			</QueryClientProvider>
		</AppErrorBoundary>
	);
}

function PopupContent() {
	return <RouterProvider router={router} />;
}
