import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Archive,
  Copy,
  MoreVertical,
  Pencil,
  RotateCcw,
  Share2,
  Trash2,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { ArchiveOnePagerModal } from "@/components/landing/ArchiveOnePagerModal";
import { DeleteOnePagerModal } from "@/components/landing/DeleteOnePagerModal";
import { RestoreOnePagerModal } from "@/components/landing/RestoreOnePagerModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { deleteOnePager, fetchOnePagers } from "@/redux/landingSlice";
import { archiveOnePager, restoreOnePager } from "@/redux/landingSlice";
import { canModifyOnePagers, isCurrentUserOwner } from "@/redux/userSlice";
import { exportOnePagerById } from "@/services/exportOnePagerPpt";
import { type OnePagerListItem, type OnePagerStatus } from "@/types/onePager";
import { formatPublishedAt } from "../preview/nationalPreview";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type OnePagerCardProps = {
  item: OnePagerListItem;
  selected?: boolean;
  onSelectToggle?: (pagerId: string) => void;
};

type CardMenuAction =
  | "export"
  | "archive"
  | "restore"
  | "edit"
  | "editReplace"
  | "createCopy"
  | "delete";

function menuActionsForStatus(status: OnePagerStatus): CardMenuAction[] {
  if (status === "PUBLISHED") {
    return ["export", "archive", "editReplace", "createCopy", "delete"];
  }
  if (status === "DRAFT") {
    return ["edit", "delete"];
  }
  // ARCHIVED (and DELETED if ever listed): export / restore / delete
  return ["export", "restore", "delete"];
}

export function OnePagerCard({
  item,
  selected = false,
  onSelectToggle,
}: OnePagerCardProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.user.currentUser);
  const { filters } = useAppSelector((state) => state.landing);
  const scoringLabel =
    item.scoring_mode === "WEIGHTED"
      ? t("home.card.weighted")
      : t("home.card.unweighted");
  const isOwner = isCurrentUserOwner(item.created_by, currentUser.id);
  const openPath =
    item.status === "PUBLISHED"
      ? `/track/${item.pager_id}`
      : `/view/${item.pager_id}`;
  // Read-only users (user_type_3) can only view + export — drop every other
  // card action (archive / restore / edit / delete).
  const canModify = canModifyOnePagers(currentUser.user_type);
  const actions = menuActionsForStatus(item.status).filter(
    (action) => canModify || action === "export",
  );

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const goEdit = (createAsNew: boolean) => {
    navigate(`/edit/${item.pager_id}`, {
      state: createAsNew ? { createAsNew: true } : undefined,
    });
  };

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await exportOnePagerById(item.pager_id);
    } catch (err) {
      console.error(err);
    } finally {
      setExporting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!isOwner) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await dispatch(
        deleteOnePager({ pagerId: item.pager_id, user: currentUser.email }),
      ).unwrap();
      void dispatch(fetchOnePagers(filters));
      setDeleteOpen(false);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : t("home.card.deleteFailed"),
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!isOwner) return;
    setArchiving(true);
    setArchiveError(null);
    try {
      await dispatch(
        archiveOnePager({ pagerId: item.pager_id, user: currentUser.email }),
      ).unwrap();
      setArchiveOpen(false);
    } catch (err) {
      setArchiveError(
        err instanceof Error ? err.message : t("home.card.archiveFailed"),
      );
    } finally {
      setArchiving(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!isOwner) return;
    setRestoring(true);
    setRestoreError(null);
    try {
      await dispatch(
        restoreOnePager({ pagerId: item.pager_id, user: currentUser.email }),
      ).unwrap();
      setRestoreOpen(false);
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : t("home.card.restoreFailed"),
      );
    } finally {
      setRestoring(false);
    }
  };

  return (
    <article className="relative overflow-hidden rounded-xl border border-border bg-card-surface shadow-sm transition-shadow hover:shadow-md">
      {onSelectToggle && (
        // Larger hit area on phones so the tap does not fall through to the
        // card Link. top/left match the cover inset (px-3 pt-3).
        <div className="absolute top-3 left-3 z-20 flex size-10 items-start justify-start sm:size-6">
          <Tooltip>
            <TooltipTrigger asChild>
              <label
                className="flex size-10 cursor-pointer items-start justify-start p-1 sm:size-6 sm:p-0"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => event.stopPropagation()}
              >
                <input
                  type="checkbox"
                  checked={selected}
                  aria-label={t("home.card.select", { title: item.title })}
                  onChange={(event) => {
                    event.stopPropagation();
                    onSelectToggle?.(item.pager_id);
                  }}
                  className="pointer-events-auto size-5 shrink-0 cursor-pointer rounded border-border bg-white accent-primary sm:size-4"
                />
              </label>
            </TooltipTrigger>
            <TooltipContent>
              <p>
                {selected ? t("home.card.addedToZip") : t("home.card.addToZip")}
              </p>
            </TooltipContent>
          </Tooltip>
        </div>
      )}

      <div className="absolute top-5 right-5 z-10">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="cursor-pointer rounded-full bg-brand-soft text-primary hover:bg-brand-soft-hover"
              aria-label={t("home.card.actions")}
            >
              <MoreVertical className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-40 p-0">
            {actions.map((action, index) => (
              <CardMenuItem
                key={action}
                action={action}
                isOwner={isOwner}
                showSeparator={index < actions.length - 1}
                onEdit={() => {
                  if (!isOwner) return;
                  navigate(`/edit/${item.pager_id}`);
                }}
                onEditReplace={() => {
                  if (!isOwner) return;
                  goEdit(false);
                }}
                onCreateCopy={() => {
                  if (!isOwner) return;
                  goEdit(true);
                }}
                onExport={() => {
                  void handleExport();
                }}
                exporting={exporting}
                onArchive={() => {
                  if (!isOwner) return;
                  setArchiveError(null);
                  setArchiveOpen(true);
                }}
                onRestore={() => {
                  if (!isOwner) return;
                  setRestoreError(null);
                  setRestoreOpen(true);
                }}
                onDelete={() => {
                  if (!isOwner) return;
                  setDeleteError(null);
                  setDeleteOpen(true);
                }}
              />
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Link
        to={openPath}
        className="block cursor-pointer text-inherit no-underline outline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        aria-label={t("home.card.open", { title: item.title })}
      >
        {/* Cover inset — grey card bg forms the border around it */}
        <div className="px-3 pt-3">
          <div className="relative h-36 overflow-hidden rounded-lg bg-white">
            <img
              src={
                item.image_signed_url ||
                item.cover_image_url ||
                "./Placeholder.png"
              }
              alt=""
              className="size-full object-cover"
            />
          </div>
        </div>

        <div className="space-y-3 p-4 text-left">
          <div className="flex items-center justify-between gap-2">
            <Badge
              variant="secondary"
              className="rounded-full bg-brand-soft text-accent-foreground hover:bg-brand-soft"
            >
              {item.pager_type === "retailer"
                ? t("home.card.retailer")
                : t("home.card.national")}
            </Badge>
            <Badge
              variant="secondary"
              className="rounded-full bg-brand-soft text-accent-foreground hover:bg-brand-soft"
            >
              {scoringLabel}
            </Badge>
          </div>
          <h3 className="text-sm font-semibold text-foreground md:text-base">
            {item.title}
          </h3>
          <p className="line-clamp-3 text-sm text-muted-foreground">
            {item.business_outcome_statement}
          </p>
          <div className="space-y-1 text-xs text-muted-foreground">
            <p>
              <span className="font-semibold text-foreground">
                {item.published_at && item.status === "PUBLISHED"
                  ? t("home.card.published")
                  : t("home.card.lastUpdated")}
              </span>{" "}
              {item.published_at && item.status === "PUBLISHED"
                ? formatPublishedAt(new Date(item.published_at))
                : item.updated_at && item.status !== "PUBLISHED"
                  ? formatPublishedAt(new Date(item.updated_at))
                  : t("home.card.notAvailable")}
            </p>
            <p>
              <span className="font-semibold text-foreground">
                {t("home.card.owner")}
              </span>{" "}
              {item.created_by}
            </p>
          </div>
        </div>
      </Link>

      <DeleteOnePagerModal
        open={deleteOpen}
        title={item.title}
        onOpenChange={setDeleteOpen}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
        deleting={deleting}
        error={deleteError}
      />
      <ArchiveOnePagerModal
        open={archiveOpen}
        title={item.title}
        onOpenChange={setArchiveOpen}
        onConfirm={() => {
          void handleConfirmArchive();
        }}
        archiving={archiving}
        error={archiveError}
      />
      <RestoreOnePagerModal
        open={restoreOpen}
        title={item.title}
        onOpenChange={setRestoreOpen}
        onConfirm={() => {
          void handleConfirmRestore();
        }}
        restoring={restoring}
        error={restoreError}
      />
    </article>
  );
}

function CardMenuItem({
  action,
  isOwner,
  showSeparator,
  onEdit,
  onEditReplace,
  onCreateCopy,
  onExport,
  exporting,
  onArchive,
  onRestore,
  onDelete,
}: {
  action: CardMenuAction;
  isOwner: boolean;
  showSeparator: boolean;
  onEdit: () => void;
  onEditReplace: () => void;
  onCreateCopy: () => void;
  onExport: () => void;
  exporting: boolean;
  onArchive: () => void;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const itemClassName = "cursor-pointer rounded-none px-3 py-2";

  let menuItem: ReactNode;

  switch (action) {
    case "export":
      menuItem = (
        <DropdownMenuItem
          className={itemClassName}
          disabled={exporting}
          onClick={onExport}
        >
          <Share2 className="size-4" />
          {exporting ? t("home.card.exporting") : t("home.card.export")}
        </DropdownMenuItem>
      );
      break;
    case "archive":
      menuItem = (
        <DropdownMenuItem
          disabled={!isOwner}
          title={
            isOwner ? undefined : t("home.card.ownerArchive")
          }
          className={itemClassName}
          onClick={() => {
            if (!isOwner) return;
            onArchive();
          }}
        >
          <Archive className="size-4" />
          {t("home.card.archive")}
        </DropdownMenuItem>
      );
      break;
    case "restore":
      menuItem = (
        <DropdownMenuItem
          disabled={!isOwner}
          title={
            isOwner ? undefined : t("home.card.ownerRestore")
          }
          className={itemClassName}
          onClick={() => {
            if (!isOwner) return;
            onRestore();
          }}
        >
          <RotateCcw className="size-4" />
          {t("home.card.restore")}
        </DropdownMenuItem>
      );
      break;
    case "edit":
      menuItem = (
        <DropdownMenuItem
          disabled={!isOwner}
          title={isOwner ? undefined : t("home.card.ownerEdit")}
          className={itemClassName}
          onClick={onEdit}
        >
          <Pencil className="size-4" />
          {t("home.card.edit")}
        </DropdownMenuItem>
      );
      break;
    case "editReplace":
      menuItem = (
        <DropdownMenuItem
          disabled={!isOwner}
          title={isOwner ? undefined : t("home.card.ownerEdit")}
          className={itemClassName}
          onClick={onEditReplace}
        >
          <Pencil className="size-4" />
          {t("home.card.editReplace")}
        </DropdownMenuItem>
      );
      break;
    case "createCopy":
      menuItem = (
        <DropdownMenuItem
          disabled={!isOwner}
          title={isOwner ? undefined : t("home.card.ownerEdit")}
          className={itemClassName}
          onClick={onCreateCopy}
        >
          <Copy className="size-4" />
          {t("home.card.createCopy")}
        </DropdownMenuItem>
      );
      break;
    case "delete":
      menuItem = (
        <DropdownMenuItem
          variant="destructive"
          disabled={!isOwner}
          title={
            isOwner ? undefined : t("home.card.ownerDelete")
          }
          className={itemClassName}
          onClick={onDelete}
        >
          <Trash2 className="size-4" />
          {t("home.card.delete")}
        </DropdownMenuItem>
      );
      break;
  }

  return (
    <>
      {menuItem}
      {showSeparator ? <DropdownMenuSeparator className="m-0" /> : null}
    </>
  );
}
