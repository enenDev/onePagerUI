import { Info, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type DeleteOnePagerModalProps = {
  open: boolean;
  title: string;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  deleting?: boolean;
  error?: string | null;
};

export function DeleteOnePagerModal({
  open,
  title,
  onOpenChange,
  onConfirm,
  deleting = false,
  error = null,
}: DeleteOnePagerModalProps) {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-4 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="pr-6 font-semibold text-foreground">
            {t("home.card.deleteTitle")}
          </DialogTitle>
        </DialogHeader>

        <div className="flex gap-2 rounded-lg bg-rose-50 px-3 py-2.5 text-sm text-rose-950">
          <Info className="mt-0.5 size-4 shrink-0 text-rose-600" />
          <p>
            {t("home.card.deleteTrying")}{" "}
            <span className="font-semibold">&apos;{title}&apos;</span>.{" "}
            {t("home.card.deleteResult")}{" "}
            <span className="font-semibold">{t("home.card.areYouSure")}</span>
          </p>
        </div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <div className="flex items-center justify-between gap-3 pt-1">
          <Button
            type="button"
            variant="outline"
            className="cursor-pointer rounded-lg border-primary text-primary hover:bg-accent hover:text-primary"
            onClick={() => onOpenChange(false)}
            disabled={deleting}
          >
            {t("home.card.cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="cursor-pointer rounded-lg"
            onClick={onConfirm}
            disabled={deleting}
          >
            <Trash2 className="size-4" />
            {deleting ? t("home.card.deleting") : t("home.card.delete")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
