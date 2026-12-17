import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/**
 * Wraps a disabled control so hover still shows the market-required tooltip.
 * Only pass `show` when the control is disabled because Market is not selected
 * (not when disabled solely for metadata/catalog loading).
 */
export function MarketRequiredTooltip({
  show,
  children,
  className = "block w-full",
  message,
}: {
  show: boolean;
  children: ReactNode;
  className?: string;
  /** Override the default filter copy (e.g. for create-form fields). */
  message?: string;
}) {
  const { t } = useTranslation();
  const text = message ?? t("home.filters.marketRequired");

  if (!show) return children;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={className}>{children}</span>
      </TooltipTrigger>
      <TooltipContent>
        <p>{text}</p>
      </TooltipContent>
    </Tooltip>
  );
}
