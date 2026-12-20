import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

// An icon button's name, shown on hover and focus (the button itself carries it as aria-label).
export const Tip = ({ label, keys, side = "bottom", children }) => (
  <Tooltip>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent side={side}>
      {label}
      {keys && <kbd className="ml-2 font-sans opacity-70">{keys}</kbd>}
    </TooltipContent>
  </Tooltip>
);
