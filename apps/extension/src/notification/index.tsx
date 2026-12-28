import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { definePegasusMessageBus } from "@webext-pegasus/transport";
import { initPegasusTransport } from "@webext-pegasus/transport/popup";
import React from "react";
import { createRoot } from "react-dom/client";

import "./notification.css";

import type { PegasusMsgProtocolMap } from "@/background";
import { AppErrorBoundary } from "@/common/AppErrorBoundary";
import { ConfirmProvider } from "@/common/Confirmation";
import { PreparingConfirmation } from "@/common/Confirmation/PreparingConfirmation";
import { identityPublicKeyConfirmationRenderer } from "@/core/chains/liquid/application/methods/getIdentityPublicKey/IdentityPublicKeyConfirmation";
import { identitySharedKeyConfirmationRenderer } from "@/core/chains/liquid/application/methods/getIdentitySharedKey/IdentitySharedKeyConfirmation";
import { processCtConfirmationRenderer } from "@/core/chains/liquid/application/methods/processConfidentialTransaction/ProcessCtConfirmation";
import { sendTransferConfirmationRenderer } from "@/core/chains/liquid/application/methods/sendTransfer/SendTransferConfirmation";
import { signIdentityConfirmationRenderer } from "@/core/chains/liquid/application/methods/signIdentity/SignIdentityConfirmation";
import { signMessageConfirmationRenderer } from "@/core/chains/liquid/application/methods/signMessage/SignMessageConfirmation";
import { signPsetConfirmationRenderer } from "@/core/chains/liquid/application/methods/signPset/SignPsetConfirmation";
import { dappAddChainConfirmationRenderer } from "@/core/extension-background/dapp-authorization/DappAddChainConfirmation";
import { dappConnectConfirmationRenderer } from "@/core/extension-background/dapp-authorization/DappConnectConfirmation";
import { dappSwitchChainConfirmationRenderer } from "@/core/extension-background/dapp-authorization/DappSwitchChainConfirmation";
import { initGlobalErrorReporting } from "@/core/report";
import { followSystemTheme } from "@/helpers/theme";
import { unlockConfirmationRenderer } from "@/routes/LocalAuth/unlockConfirmationRenderer";

import ActionsHandler from "./ActionsHandler";

initPegasusTransport();
initGlobalErrorReporting();
followSystemTheme();

const messageBus = definePegasusMessageBus<PegasusMsgProtocolMap>();
const queryClient = new QueryClient();
const rootElement = document.getElementById("root");

if (!rootElement) {
	throw new Error("Notification root element was not found");
}

const confirmationRenderers = [
	dappConnectConfirmationRenderer,
	dappAddChainConfirmationRenderer,
	dappSwitchChainConfirmationRenderer,
	processCtConfirmationRenderer,
	sendTransferConfirmationRenderer,
	signIdentityConfirmationRenderer,
	identityPublicKeyConfirmationRenderer,
	identitySharedKeyConfirmationRenderer,
	signMessageConfirmationRenderer,
	signPsetConfirmationRenderer,
	unlockConfirmationRenderer,
];

createRoot(rootElement).render(
	<React.StrictMode>
		<AppErrorBoundary>
			<QueryClientProvider client={queryClient}>
				<ConfirmProvider renderers={confirmationRenderers} idle={<PreparingConfirmation />}>
					<ActionsHandler messageBus={messageBus} />
				</ConfirmProvider>
			</QueryClientProvider>
		</AppErrorBoundary>
	</React.StrictMode>,
);
