import React from "react";
import { AlertTriangle, Ban, CheckCircle2, Trash2, X } from "lucide-react";
import type { CropCycle, CropStatus } from "../../services/farm.service";
import { STATUS_LABEL, STATUS_STYLE } from "../../lib/cropCycleStatus";

/** "Tanggalin ang sakahan?" confirmation on the farm details screen. */
export const DeleteFarmDialog: React.FC<{
  farmName: string;
  deleting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ farmName, deleting, onConfirm, onCancel }) => (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-pula-soft flex items-center justify-center text-pula shrink-0">
            <Trash2 className="h-6 w-6" />
          </div>
          <div>
            <h3 className="font-display text-lg font-black text-uling">
              Tanggalin ang sakahan?
            </h3>
            <p className="text-sm font-medium text-gabi">
              Hindi na ito maibabalik.
            </p>
          </div>
        </div>
        <p className="text-sm font-medium text-gabi">
          Matatanggal din ang lahat ng pananim (crop cycles) na nakatala
          sa <span className="font-bold">{farmName}</span>.
        </p>
        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={onConfirm}
            disabled={deleting}
            className="inline-flex min-h-13 items-center justify-center gap-2 rounded-2xl bg-pula text-base font-black text-white transition-colors hover:bg-pula-dark disabled:opacity-60"
          >
            <Trash2 className="h-5 w-5" />
            {deleting ? "Tinatanggal..." : "Oo, tanggalin"}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-ulap text-base font-bold text-gabi transition-colors hover:bg-guhit"
          >
            Huwag na
          </button>
        </div>
      </div>
    </div>
);

/** A crop cycle's window: change its status while active, or delete it. */
export const ManageCycleDialog: React.FC<{
  cycle: CropCycle;
  busy: boolean;
  /** Showing the "are you sure" step for deleting. */
  confirmingDelete: boolean;
  onClose: () => void;
  onChangeStatus: (status: CropStatus) => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}> = ({
  cycle,
  busy,
  confirmingDelete,
  onClose,
  onChangeStatus,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
}) => (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-lg font-black text-uling capitalize truncate">
              {cycle.variety || cycle.cropType || "Mais"}
            </h3>
            <p className="mt-0.5 flex items-center gap-2 text-sm font-medium text-gabi">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[13px] font-bold ${STATUS_STYLE[cycle.status]}`}
              >
                {STATUS_LABEL[cycle.status]}
              </span>
              <span className="font-bold text-palay">
                {Number(cycle.areaHectares).toFixed(2)} ektarya
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Isara"
            className="w-10 h-10 shrink-0 rounded-xl bg-ulap flex items-center justify-center text-gabi hover:bg-guhit disabled:opacity-60"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {confirmingDelete ? (
          <div className="space-y-3">
            <p className="rounded-2xl bg-pula-soft border-2 border-pula-soft px-4 py-3 text-sm font-semibold text-pula-dark">
              Sigurado ka bang tatanggalin ang pananim na ito? Hindi na
              ito maibabalik.
            </p>
            <button
              type="button"
              onClick={onConfirmDelete}
              disabled={busy}
              className="inline-flex w-full min-h-13 items-center justify-center gap-2 rounded-2xl bg-pula text-base font-black text-white transition-colors hover:bg-pula-dark disabled:opacity-60"
            >
              <Trash2 className="h-5 w-5" />
              {busy ? "Tinatanggal..." : "Oo, tanggalin"}
            </button>
            <button
              type="button"
              onClick={onCancelDelete}
              disabled={busy}
              className="inline-flex w-full min-h-12 items-center justify-center rounded-2xl bg-ulap text-base font-bold text-gabi transition-colors hover:bg-guhit disabled:opacity-60"
            >
              Huwag na
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {/* Status actions only make sense for an ACTIVE cycle. */}
            {cycle.status === "ACTIVE" ? (
              <>
                <p className="text-sm font-black uppercase tracking-wide text-gabi">
                  Baguhin ang katayuan
                </p>
                <button
                  type="button"
                  onClick={() => onChangeStatus("HARVESTED")}
                  disabled={busy}
                  className="inline-flex w-full min-h-13 items-center justify-center gap-2 rounded-2xl bg-mais text-base font-black text-white transition-colors hover:bg-kahel disabled:opacity-60"
                >
                  <CheckCircle2 className="h-5 w-5" />
                  Naani na (Harvested)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeStatus("FAILED")}
                  disabled={busy}
                  className="inline-flex w-full min-h-13 items-center justify-center gap-2 rounded-2xl bg-pula-soft text-base font-bold text-pula-dark transition-colors hover:bg-pula-soft disabled:opacity-60"
                >
                  <AlertTriangle className="h-5 w-5" />
                  Nabigo (Failed)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeStatus("CANCELLED")}
                  disabled={busy}
                  className="inline-flex w-full min-h-13 items-center justify-center gap-2 rounded-2xl bg-ulap text-base font-bold text-gabi transition-colors hover:bg-guhit disabled:opacity-60"
                >
                  <Ban className="h-5 w-5" />
                  Kanselahin (Cancelled)
                </button>
              </>
            ) : (
              <div className="rounded-2xl bg-ulap border-2 border-guhit px-4 py-3 text-sm font-medium text-gabi">
                Sarado na ang pananim na ito. Maaari mo pa rin itong
                tanggalin sa talaan.
              </div>
            )}

            <div className="pt-1">
              <button
                type="button"
                onClick={onAskDelete}
                disabled={busy}
                className="inline-flex w-full min-h-13 items-center justify-center gap-2 rounded-2xl border-2 border-pula/40 bg-pula-soft text-base font-bold text-pula-dark transition-colors hover:bg-pula-soft disabled:opacity-60"
              >
                <Trash2 className="h-5 w-5" />
                Tanggalin ang Pananim
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
);
