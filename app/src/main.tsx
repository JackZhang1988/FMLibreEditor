import React from "react";
import ReactDOM from "react-dom/client";
// Archivo, with its width axis: the app's one typeface, bundled so Windows and macOS read alike (SIL OFL 1.1).
import "@fontsource-variable/archivo/wdth.css";
// The saved theme, applied before the app first draws (see `theme.ts`).
import "./theme";
// The saved scale, table density and band colours, applied the same way (see `appearance.ts`).
import "./appearance";
import App from "./App";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
