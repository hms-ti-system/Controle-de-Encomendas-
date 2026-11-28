import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  Eye,
  FileSignature,
  Mail,
  PackageCheck,
  Smartphone,
} from 'lucide-react';
import { formatShortDateBR, getStatusLabel } from '../lib/utils';
import { markNotificationRead, updateUserUnitProfile } from '../services/parcelService';
import type { AppNotification, Parcel, UserProfile } from '../types/parcel';

interface ResidentMobileViewProps {
  profile: UserProfile;
  parcels: Parcel[];
  notifications: AppNotification[];
  isStaffUser: boolean;
  onSelectParcel: (parcel: Parcel) => void;
  onOpenSignaturePad: (parcel: Parcel) => void;
  onProfileUpdated: () => void;
  onSwitchGmailAccount: () => void;
}

export const ResidentMobileView: React.FC<ResidentMobileViewProps> = ({
  profile,
  parcels,
  notifications,
  isStaffUser,
  onSelectParcel,
  onOpenSignaturePad,
  onProfileUpdated,
  onSwitchGmailAccount,
}) => {
  const [unitInput, setUnitInput] = useState(profile.unit || '');
  const [phoneInput, setPhoneInput] = useState(profile.phone || '');
  const [savingUnit, setSavingUnit] = useState(false);
  const [unitSaved, setUnitSaved] = useState(false);

  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  // If staff/admin is viewing "Meu Celular", show either their own email/uid parcels or all waiting parcels so they can test signing directly
  const residentParcels = useMemo(() => {
    if (!isStaffUser) return parcels;
    const own = parcels.filter(
      (p) => p.residentUid === profile.uid || p.residentEmail === profile.email
    );
    return own.length > 0 ? own : parcels;
  }, [parcels, isStaffUser, profile.uid, profile.email]);

  const pendingParcels = useMemo(
    () => residentParcels.filter((p) => p.status !== 'delivered'),
    [residentParcels]
  );

  const deliveredParcels = useMemo(
    () => residentParcels.filter((p) => p.status === 'delivered'),
    [residentParcels]
  );

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.read),
    [notifications]
  );

  const handleEnableBrowserNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
    } catch {
      // Ignore permission rejection
    }
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUnit(true);
    setUnitSaved(false);
    try {
      await updateUserUnitProfile(profile.uid, {
        name: profile.name,
        unit: unitInput,
        phone: phoneInput,
        pushEnabled: true,
      });
      setUnitSaved(true);
      onProfileUpdated();
    } finally {
      setSavingUnit(false);
    }
  };

  const handleOpenNotification = async (notif: AppNotification) => {
    if (!notif.read) {
      await markNotificationRead(notif.id);
    }
    const target = parcels.find((p) => p.id === notif.parcelId);
    if (target) {
      if (target.status !== 'delivered') {
        onOpenSignaturePad(target);
      } else {
        onSelectParcel(target);
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Celular do Morador
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Receba alertas instantâneos da portaria e assine na tela para confirmar a entrega da sua encomenda.
          </p>
        </div>

        {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
          <button
            type="button"
            onClick={handleEnableBrowserNotifications}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <BellRing className="w-4 h-4" />
            Ativar Alertas no Celular
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Instant Notification Feed + Unit Setup */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Bell className="w-4 h-4 text-blue-700" />
                Notificações Instantâneas
              </h2>
              <span className="text-xs font-mono-tabular text-slate-500">
                {unreadNotifications.length} não lidas
              </span>
            </div>

            {notifications.length === 0 ? (
              <div className="py-8 text-center">
                <Smartphone className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-medium text-slate-700">
                  Nenhuma notificação ainda
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Assim que o porteiro cadastrar uma encomenda, o alerta aparece aqui na hora.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
                {notifications.slice(0, 15).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => void handleOpenNotification(n)}
                    className={`w-full text-left py-3 px-2 rounded-xl transition-colors hover:bg-slate-50 flex flex-col gap-1 ${
                      !n.read ? 'bg-blue-50/60' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {n.title}
                      </span>
                      <span className="text-[11px] font-mono-tabular text-slate-500 shrink-0">
                        {formatShortDateBR(n.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleSaveUnit}
            className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
          >
            <h2 className="text-sm font-semibold text-slate-900">
              Minha Unidade e Contato
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Apartamento / Bloco
                </label>
                <input
                  type="text"
                  value={unitInput}
                  onChange={(e) => setUnitInput(e.target.value)}
                  maxLength={40}
                  placeholder="Ex: Apto 302 - Bloco B"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Celular / WhatsApp
                </label>
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  maxLength={30}
                  placeholder="(11) 99999-9999"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-emerald-700 font-medium">
                {unitSaved ? 'Unidade atualizada.' : ''}
              </span>
              <button
                type="submit"
                disabled={savingUnit}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
              >
                {savingUnit ? 'Salvando...' : 'Salvar Unidade'}
              </button>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
              <div className="min-w-0 flex items-center gap-2 text-xs text-slate-600">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{profile.email}</span>
              </div>
              <button
                type="button"
                onClick={onSwitchGmailAccount}
                className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
              >
                Trocar Gmail
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Parcels Ready for Signature & Delivered Receipts */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-700" />
                Encomendas Prontas para Retirada / Assinatura ({pendingParcels.length})
              </h2>
            </div>

            {pendingParcels.length === 0 ? (
              <div className="py-8 text-center">
                <PackageCheck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-medium text-slate-700">
                  Nenhuma encomenda pendente no momento
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingParcels.map((parcel) => (
                  <div
                    key={parcel.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">{parcel.platform}</span>
                        <span aria-hidden="true">·</span>
                        <span>{parcel.unit}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          {formatShortDateBR(parcel.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900">
                        {parcel.recipientName}
                      </p>
                      <p className="text-xs text-slate-600">
                        Remetente: {parcel.senderName} · {getStatusLabel(parcel.status)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSelectParcel(parcel)}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Eye className="w-4 h-4" />
                        Ver Foto
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenSignaturePad(parcel)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <FileSignature className="w-4 h-4" />
                        Assinar na Tela
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              Comprovantes Assinados ({deliveredParcels.length})
            </h2>

            {deliveredParcels.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                As entregas confirmadas com sua assinatura digital aparecerão aqui.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {deliveredParcels.slice(0, 10).map((parcel) => (
                  <div
                    key={parcel.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500 flex items-center gap-2">
                        <span className="font-semibold text-slate-800">{parcel.platform}</span>
                        <span aria-hidden="true">·</span>
                        <span>Remetente: {parcel.senderName}</span>
                      </div>
                      <p className="text-xs font-medium text-slate-900 mt-0.5 truncate">
                        Assinado por {parcel.receivedByName} em{' '}
                        <span className="font-mono-tabular">
                          {formatShortDateBR(parcel.deliveredAt)}
                        </span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectParcel(parcel)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0"
                    >
                      Ver Comprovante
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
