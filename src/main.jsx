import { createRoot } from "react-dom/client";
import "./index.css";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import App from "./app/App";

createRoot(document.getElementById("root")).render(
  <TooltipProvider delayDuration={300}>
    <App />
    <Toaster position="bottom-center" />
  </TooltipProvider>,
);
