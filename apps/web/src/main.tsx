import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./index.css";
import { Web3Provider } from "@/contexts/Web3Provider";

import App from "./App.tsx";

createRoot(document.getElementById("root")!).render(
	<Web3Provider>
		<StrictMode>
			<App />
		</StrictMode>
	</Web3Provider>,
);
