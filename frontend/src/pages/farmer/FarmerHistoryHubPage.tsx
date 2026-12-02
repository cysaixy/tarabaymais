/**
 * FarmerHistoryHubPage — Main entry point for all history sections
 * Navigation cards to Activities, Observations, Disasters, Sync Queue
 */

import React from "react";
import { useNavigate } from "react-router-dom";
import { useFarmSelection } from "../../context/farmSelectionContext";
import {
  AlertTriangle,
  Send,
  Loader2 as IrrigationIcon,
  Database,
  ChevronRight,
  History,
} from "lucide-react";
import { BottomNav } from "../../components/BottomNav";
import { FarmerPageHeader } from "../../components/farmer/FarmerPageHeader";

interface HistorySection {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  color: string;
  bg: string;
  route: string;
  badge?: string;
  badgeColor?: string;
}

const SECTIONS: HistorySection[] = [
  {
    id: "activities",
    title: "Mga gawain",
    description: "Abono, patubig, pagkontrol ng peste at ani, kasama ang gastos at petsa",
    icon: <Send className="w-6 h-6 stroke-[2.2]" />,
    color: "text-langit-dark",
    bg: "bg-langit-soft",
    route: "/farmer/history/activities",
    badgeColor: "bg-langit",
  },
  {
    id: "observations",
    title: "Mga napansin",
    description: "Sakit at peste, resulta ng pagsusuri, litrato at tindi ng problema",
    icon: <AlertTriangle className="w-6 h-6 stroke-[2.2]" />,
    color: "text-mais-dark",
    bg: "bg-mais-soft",
    route: "/farmer/history/observations",
    badgeColor: "bg-kahel",
  },
  {
    id: "disasters",
    title: "Mga ulat ng pinsala",
    description: "Baha at bagyo, bahagdan ng pinsala, tinatayang lugi at katayuan ng ulat",
    icon: <IrrigationIcon className="w-6 h-6 stroke-[2.2]" />,
    color: "text-pula-dark",
    bg: "bg-pula-soft",
    route: "/farmer/history/disasters",
    badgeColor: "bg-pula",
  },
  {
    id: "sync-queue",
    title: "Hindi pa naipapadala",
    description: "Mga talang nakatabi habang walang signal; maaari mong ipadala dito",
    icon: <Database className="w-6 h-6 stroke-[2.2]" />,
    color: "text-palay",
    bg: "bg-palay-soft",
    route: "/farmer/history/sync-queue",
    badgeColor: "bg-palay",
  },
];

export const FarmerHistoryHubPage: React.FC = () => {
  const navigate = useNavigate();
  const { selectedFarm } = useFarmSelection();

  const locationLabel = selectedFarm
    ? `${selectedFarm.name} • ${selectedFarm.barangay}, ${selectedFarm.municipality}`
    : "Pumili ng sakahan";

  return (
    <div className="min-h-screen w-full bg-ulap font-body text-uling">
      <div className="relative mx-auto flex h-dvh w-full max-w-2xl flex-col overflow-hidden">

        {/* Header */}
        <FarmerPageHeader
          title="Talaan"
          subtitle={`Lahat ng ginawa at iniulat mo · ${locationLabel}`}
          backTo="/farmer"
          backLabel="Bumalik sa Tahanan"
          maisy="default"
        />

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-5 pb-32 sm:pb-32 space-y-4 overflow-y-auto">

          {/* Farm Context Card */}
          <div className="rounded-2xl border border-guhit-strong/80 bg-palay-soft/50 p-4 flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-palay flex items-center justify-center text-white shrink-0">
              <History className="w-6 h-6 stroke-[2.2]" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-extrabold text-sm text-palay-dark leading-tight">
                Kasaysayan para sa <strong>{selectedFarm?.name || "Sakahan"}</strong>
              </p>
              <p className="text-sm text-palay/90 mt-0.5 leading-snug">
                {selectedFarm ? `${selectedFarm.barangay}, ${selectedFarm.municipality}, Cagayan` : "Wala pang napiling sakahan"}
              </p>
            </div>
          </div>

          {/* Section Cards */}
          <div className="space-y-3">
            {SECTIONS.map(section => (
              <button
                key={section.id}
                type="button"
                onClick={() => navigate(section.route)}
                className="w-full relative group bg-white rounded-2xl border border-guhit/80 shadow-xs p-4 flex items-center gap-4 text-left hover:border-guhit-strong hover:shadow-md transition-all cursor-pointer touch-manipulation"
              >
                <div className={`w-14 h-14 rounded-xl flex items-center justify-center shrink-0 ${section.bg}`}>
                  {section.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-display font-extrabold text-base text-uling leading-tight group-hover:text-palay transition-colors">
                    {section.title}
                  </h3>
                  <p className="text-[13px] sm:text-sm text-gabi mt-0.5 leading-relaxed line-clamp-2">
                    {section.description}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {section.badge && (
                    <span className={`px-2 py-0.5 rounded-full text-[13px] font-bold text-white ${section.badgeColor}`}>
                      {section.badge}
                    </span>
                  )}
                  <ChevronRight className="w-5 h-5 text-gabi/70 group-hover:text-palay transition-all" />
                </div>
              </button>
            ))}
          </div>

          {/* Quick Tips */}
          <div className="rounded-2xl border border-guhit-strong/80 bg-palay-soft/50 p-4 space-y-2">
            <p className="text-[13px] font-black text-palay-dark uppercase tracking-wide flex items-center gap-1">
              <History className="w-3.5 h-3.5" /> Mga paalala
            </p>
            <ul className="text-[13px] text-palay-dark space-y-1 pl-4 list-disc">
              <li>Pumili ng ibang sakahan o pananim sa <strong>Tahanan</strong></li>
              <li>Bawat bahagi ay may <strong>pagpili ng petsa</strong> (30 araw, ngayong taniman o lahat) at <strong>kopya</strong> na mabubuksan sa Excel</li>
              <li>Ang <strong>mga talang hindi pa naipapadala</strong> ay kusang ipinapadala kapag may signal, o maaari mo itong ipadala dito</li>
              <li>Pindutin ang isang tala para makita ang <strong>buong detalye</strong></li>
            </ul>
          </div>

        </main>

        {/* Bottom Nav */}
        <BottomNav active="history" />

      </div>
    </div>
  );
};

export default FarmerHistoryHubPage;