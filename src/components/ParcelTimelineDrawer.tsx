import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileSignature,
  Image as ImageIcon,
  MessageCircle,
  Package,
  Send,
  UserCheck,
  X,
} from 'lucide-react';
import { formatDateTimeBR, getStatusLabel } from '../lib/utils';
import { fetchParcelMedia, subscribeParcelMovements } from '../services/parcelService';
import type { Parcel, ParcelMedia, ParcelMovement } from '../types/parcel';

interface ParcelTimelineDrawerProps {
  parcel: Parcel | null;
  canManageAsStaff: boolean;
  onClose: () => void;
  onRequestSignature: (parcel: Parcel) => Promise<void>;
  onOpenSignaturePad: (parcel: Parcel) => void;
  onOpenWhatsApp: (parcel: Parcel) => void;
}

export const ParcelTimelineDrawer: React.FC<ParcelTimelineDrawerProps> = ({
  parcel,
  canManageAsStaff,
  onClose,
  onRequestSignature,
  onOpenSignaturePad,
  onOpenWhatsApp,
}) => {
  const [movements, setMovements] = useState<ParcelMovement[]>([]);
  const [mediaMap, setMediaMap] = useState<Record<string, ParcelMedia>>({});
  const [zoomSrc, setZoomSrc] = useState<string>('');
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    if (!parcel) {
      setMovements([]);
      return;
    }
    const unsub = subscribeParcelMovements(parcel.id, (list) => {
      setMovements(list);
    });
    return () => unsub();
  }, [parcel]);

  useEffect(() => {
    if (!parcel) return;
    const idsToFetch = new Set<string>();
    if (parcel.labelPhotoId) idsToFetch.add(parcel.labelPhotoId);
    if (parcel.packagePhotoId) idsToFetch.add(parcel.packagePhotoId);
    if (parcel.deliveryPhotoId) idsToFetch.add(parcel.deliveryPhotoId);
    if (parcel.signaturePhotoId) idsToFetch.add(parcel.signaturePhotoId);
    movements.forEach((m) => {
      if (m.photoId) idsToFetch.add(m.photoId);
      if (m.signaturePhotoId) idsToFetch.add(m.signaturePhotoId);
    });

    idsToFetch.forEach((mediaId) => {
      if (!mediaMap[mediaId]) {
        void fetchParcelMedia(mediaId)
          .then((media) => {
            if (media) {
              setMediaMap((prev) => ({ ...prev, [mediaId]: media }));
            }
          })
          .catch(() => {
            // Handled cleanly
          });
      }
    });
  }, [parcel, movements, mediaMap]);

  if (!parcel) return null;

  const handleRequestRemoteSign = async () => {
    setRequesting(true);
    try {
      await onRequestSignature(parcel);
    } finally {
      setRequesting(false);
    }
  };

  const labelMedia = parcel.labelPhotoId ? mediaMap[parcel.labelPhotoId] : undefined;
  const packageMedia = parcel.packagePhotoId ? mediaMap[parcel.packagePhotoId] : undefined;
  const signatureMedia = parcel.signaturePhotoId ? mediaMap[parcel.signaturePhotoId] : undefined;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[2px] flex justify-end"
        role="dialog"
        aria-modal="true"
        aria-label="Histórico da Encomenda"
      >
        <div className="w-full max-w-xl bg-white h-full border-l border-slate-200 shadow-2xl flex flex-col">
          <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-800">{parcel.platform}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{parcel.trackingCode || 'Sem rastreio'}</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 mt-1">
                {parcel.recipientName} — {parcel.unit}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Remetente: {parcel.senderName}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              aria-label="Fechar detalhes"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {/* Current Status Banner */}
            <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-3">
                {parcel.status === 'delivered' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                ) : (
                  <Clock className="w-5 h-5 text-amber-700 shrink-0" />
                )}
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {getStatusLabel(parcel.status)}
                  </p>
                  <p className="text-xs text-slate-500 font-mono-tabular mt-0.5">
                    Recebida em {formatDateTimeBR(parcel.createdAt)}
                  </p>
                </div>
              </div>

              {parcel.status !== 'delivered' && (
                <button
                  type="button"
                  onClick={() => onOpenSignaturePad(parcel)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <FileSignature className="w-4 h-4" />
                  Assinar Entrega
                </button>
              )}
            </div>

            {canManageAsStaff && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 p-3.5 rounded-xl border border-slate-200 bg-white">
                <button
                  type="button"
                  onClick={() => onOpenWhatsApp(parcel)}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Enviar WhatsApp ao Morador
                </button>

                {parcel.status === 'waiting_pickup' && (
                  <button
                    type="button"
                    disabled={requesting}
                    onClick={handleRequestRemoteSign}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {requesting ? 'Enviando...' : 'Pedir assinatura no celular'}
                  </button>
                )}
              </div>
            )}

            {/* Quick Photos Summary */}
            <div>
              <h3 className="text-xs font-semibold text-slate-900 mb-3 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-slate-500" />
                Registros Fotográficos e Assinatura
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {labelMedia && (
                  <button
                    type="button"
                    onClick={() => setZoomSrc(labelMedia.dataUrl)}
                    className="group text-left rounded-xl border border-slate-200 overflow-hidden bg-white hover:border-slate-400 transition-colors"
                  >
                    <img
                      src={labelMedia.dataUrl}
                      alt="Foto da etiqueta de envio"
                      className="w-full h-24 object-cover"
                    />
                    <div className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700">
                      Etiqueta de envio
                    </div>
                  </button>
                )}

                {packageMedia && (
                  <button
                    type="button"
                    onClick={() => setZoomSrc(packageMedia.dataUrl)}
                    className="group text-left rounded-xl border border-slate-200 overflow-hidden bg-white hover:border-slate-400 transition-colors"
                  >
                    <img
                      src={packageMedia.dataUrl}
                      alt="Foto da embalagem"
                      className="w-full h-24 object-cover"
                    />
                    <div className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700">
                      Foto da caixa
                    </div>
                  </button>
                )}

                {signatureMedia && (
                  <button
                    type="button"
                    onClick={() => setZoomSrc(signatureMedia.dataUrl)}
                    className="group text-left rounded-xl border border-emerald-200 overflow-hidden bg-white hover:border-emerald-400 transition-colors"
                  >
                    <img
                      src={signatureMedia.dataUrl}
                      alt="Assinatura digital do morador"
                      className="w-full h-24 object-contain bg-slate-50 p-1"
                    />
                    <div className="px-2.5 py-1.5 text-[11px] font-medium text-emerald-800">
                      Assinatura ({parcel.receivedByName})
                    </div>
                  </button>
                )}
              </div>
            </div>

            {/* Chronological Audit Timeline */}
            <div>
              <h3 className="text-xs font-semibold text-slate-900 mb-3 flex items-center gap-1.5">
                <Package className="w-4 h-4 text-slate-500" />
                Linha do Tempo de Movimentações ({movements.length})
              </h3>

              <div className="space-y-4">
                {movements.map((mov, idx) => {
                  const movPhoto = mov.photoId ? mediaMap[mov.photoId] : undefined;
                  const movSig = mov.signaturePhotoId ? mediaMap[mov.signaturePhotoId] : undefined;

                  return (
                    <div
                      key={mov.id}
                      className="relative pl-6 pb-4 border-b border-slate-100 last:border-b-0"
                    >
                      <div className="absolute left-0 top-1.5 w-3 h-3 rounded-full border-2 border-slate-900 bg-white" />
                      {idx < movements.length - 1 && (
                        <div className="absolute left-[5px] top-5 bottom-0 w-px bg-slate-200" />
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {mov.title}
                        </span>
                        <span className="text-xs font-mono-tabular text-slate-500">
                          {formatDateTimeBR(mov.createdAt)}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {mov.description}
                      </p>

                      <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Registrado por {mov.actorName}</span>
                      </div>

                      {(movPhoto || movSig) && (
                        <div className="mt-3 flex flex-wrap gap-2.5">
                          {movPhoto && (
                            <button
                              type="button"
                              onClick={() => setZoomSrc(movPhoto.dataUrl)}
                              className="rounded-lg border border-slate-200 overflow-hidden hover:border-slate-400 transition-colors"
                            >
                              <img
                                src={movPhoto.dataUrl}
                                alt={`Foto da movimentação ${mov.title}`}
                                className="w-28 h-20 object-cover"
                              />
                            </button>
                          )}
                          {movSig && (
                            <button
                              type="button"
                              onClick={() => setZoomSrc(movSig.dataUrl)}
                              className="rounded-lg border border-emerald-200 bg-slate-50 overflow-hidden hover:border-emerald-400 transition-colors"
                            >
                              <img
                                src={movSig.dataUrl}
                                alt="Assinatura do recebimento"
                                className="w-36 h-20 object-contain p-1"
                              />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {zoomSrc && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4"
          onClick={() => setZoomSrc('')}
        >
          <button
            type="button"
            onClick={() => setZoomSrc('')}
            className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20"
            aria-label="Fechar visualização"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={zoomSrc}
            alt="Ampliação do registro"
            className="max-w-full max-h-[88vh] rounded-xl bg-white object-contain"
          />
        </div>
      )}
    </>
  );
};
