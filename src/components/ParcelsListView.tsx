import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  FileSignature,
  MessageCircle,
  Package,
  Search,
  Send,
} from 'lucide-react';
import { formatShortDateBR, getStatusLabel } from '../lib/utils';
import { PLATFORMS, type Parcel, type ParcelStatus } from '../types/parcel';

interface ParcelsListViewProps {
  parcels: Parcel[];
  canManageAsStaff: boolean;
  onSelectParcel: (parcel: Parcel) => void;
  onOpenSignaturePad: (parcel: Parcel) => void;
  onRequestSignature: (parcel: Parcel) => Promise<void>;
  onOpenWhatsApp: (parcel: Parcel) => void;
  onGoToReceive?: () => void;
}

export const ParcelsListView: React.FC<ParcelsListViewProps> = ({
  parcels,
  canManageAsStaff,
  onSelectParcel,
  onOpenSignaturePad,
  onRequestSignature,
  onOpenWhatsApp,
  onGoToReceive,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ParcelStatus>('all');
  const [platformFilter, setPlatformFilter] = useState<string>('all');

  const counts = useMemo(() => {
    let waiting = 0;
    let awaitingSig = 0;
    let delivered = 0;
    parcels.forEach((p) => {
      if (p.status === 'waiting_pickup') waiting += 1;
      else if (p.status === 'awaiting_signature') awaitingSig += 1;
      else if (p.status === 'delivered') delivered += 1;
    });
    return { total: parcels.length, waiting, awaitingSig, delivered };
  }, [parcels]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return parcels.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (platformFilter !== 'all' && p.platform !== platformFilter) return false;
      if (!q) return true;
      return (
        p.recipientName.toLowerCase().includes(q) ||
        p.senderName.toLowerCase().includes(q) ||
        p.unit.toLowerCase().includes(q) ||
        p.trackingCode.toLowerCase().includes(q) ||
        p.platform.toLowerCase().includes(q)
      );
    });
  }, [parcels, searchQuery, statusFilter, platformFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Controle de Encomendas
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Acompanhe mercadorias recebidas, solicitações de assinatura e comprovantes com fotos, datas e horários.
          </p>
        </div>

        {canManageAsStaff && onGoToReceive && (
          <button
            type="button"
            onClick={onGoToReceive}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            Nova Encomenda
          </button>
        )}
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total registradas</div>
          <div className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
            {counts.total}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Aguardando retirada</div>
          <div className="text-2xl font-bold text-amber-700 font-mono-tabular mt-1">
            {counts.waiting}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Aguardando assinatura</div>
          <div className="text-2xl font-bold text-blue-700 font-mono-tabular mt-1">
            {counts.awaitingSig}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Entregues com assinatura</div>
          <div className="text-2xl font-bold text-emerald-700 font-mono-tabular mt-1">
            {counts.delivered}
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
          {[
            { id: 'all', label: 'Todas' },
            { id: 'waiting_pickup', label: 'Aguardando Retirada' },
            { id: 'awaiting_signature', label: 'Pendente Assinatura' },
            { id: 'delivered', label: 'Entregues' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id as 'all' | ParcelStatus)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar morador, loja, apto..."
              className="w-full sm:w-64 min-h-[42px] pl-9 pr-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            aria-label="Filtrar por plataforma"
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">Todas plataformas</option>
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Parcels Table / Empty State */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <Package className="w-9 h-9 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-900">
            Nenhuma encomenda encontrada
          </p>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            {parcels.length === 0
              ? 'Registre a primeira encomenda fotografando a etiqueta na aba Receber.'
              : 'Tente limpar os filtros ou buscar por outro nome ou unidade.'}
          </p>
          {parcels.length === 0 && canManageAsStaff && onGoToReceive && (
            <button
              type="button"
              onClick={onGoToReceive}
              className="mt-4 min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
            >
              Registrar Primeira Encomenda
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="divide-y divide-slate-200">
            {filtered.map((parcel) => (
              <div
                key={parcel.id}
                className="p-4 sm:px-5 hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-900">{parcel.platform}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-700">{parcel.unit}</span>
                    {parcel.trackingCode && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{parcel.trackingCode}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      Entrada {formatShortDateBR(parcel.createdAt)}
                    </span>
                  </div>

                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {parcel.recipientName}
                  </div>

                  <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
                    <span>Remetente: {parcel.senderName}</span>
                    {parcel.status === 'delivered' && parcel.receivedByName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          Assinado por {parcel.receivedByName} em{' '}
                          <span className="font-mono-tabular">
                            {formatShortDateBR(parcel.deliveredAt)}
                          </span>
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 shrink-0">
                  {/* Explicit text + icon status indicator (never hue-only) */}
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium">
                    {parcel.status === 'delivered' ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                        <span className="text-emerald-800">{getStatusLabel(parcel.status)}</span>
                      </>
                    ) : parcel.status === 'awaiting_signature' ? (
                      <>
                        <FileSignature className="w-4 h-4 text-blue-700" />
                        <span className="text-blue-800">{getStatusLabel(parcel.status)}</span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-4 h-4 text-amber-700" />
                        <span className="text-amber-800">{getStatusLabel(parcel.status)}</span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectParcel(parcel)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Fotos e Histórico ({parcel.movementCount})
                    </button>

                    {canManageAsStaff && (
                      <button
                        type="button"
                        onClick={() => onOpenWhatsApp(parcel)}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800 hover:bg-emerald-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                      </button>
                    )}

                    {canManageAsStaff && parcel.status === 'waiting_pickup' && (
                      <button
                        type="button"
                        onClick={() => void onRequestSignature(parcel)}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Pedir Assinatura
                      </button>
                    )}

                    {parcel.status !== 'delivered' && (
                      <button
                        type="button"
                        onClick={() => onOpenSignaturePad(parcel)}
                        className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <FileSignature className="w-3.5 h-3.5" />
                        Assinar Entrega
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
