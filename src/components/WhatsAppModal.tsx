import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  Send,
  X,
} from 'lucide-react';
import {
  buildParcelWhatsAppMessage,
  buildWhatsAppDirectUrl,
} from '../lib/utils';
import {
  sendParcelWhatsAppMessage,
  type WhatsAppDispatchResult,
} from '../services/parcelService';
import type { Parcel, Resident, UserProfile } from '../types/parcel';

interface WhatsAppModalProps {
  parcel: Parcel | null;
  profile: UserProfile;
  residents: Resident[];
  onClose: () => void;
}

export const WhatsAppModal: React.FC<WhatsAppModalProps> = ({
  parcel,
  profile,
  residents,
  onClose,
}) => {
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<WhatsAppDispatchResult | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!parcel) return;
    setErrorMsg('');
    setResult(null);
    setCopied(false);

    const matchedResident = residents.find(
      (r) =>
        (parcel.residentUid && r.linkedUid === parcel.residentUid) ||
        (parcel.residentEmail && r.email === parcel.residentEmail) ||
        r.unit.trim().toLowerCase() === parcel.unit.trim().toLowerCase()
    );

    setPhone(parcel.residentPhone || matchedResident?.phone || '');
    setMessage(
      buildParcelWhatsAppMessage({
        recipientName: parcel.recipientName,
        unit: parcel.unit,
        platform: parcel.platform,
        senderName: parcel.senderName,
        trackingCode: parcel.trackingCode,
        appUrl: typeof window !== 'undefined' ? window.location.origin : '',
      })
    );
  }, [parcel, residents]);

  if (!parcel) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSending(true);
    try {
      const dispatchRes = await sendParcelWhatsAppMessage({
        parcel,
        phone,
        message,
        actorName: profile.name,
        actorRole: profile.role,
      });
      setResult(dispatchRes);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao enviar mensagem pelo WhatsApp.'
      );
    } finally {
      setSending(false);
    }
  };

  const directPreviewUrl = phone.replace(/\D/g, '').length >= 10
    ? buildWhatsAppDirectUrl(phone, message)
    : '';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Enviar mensagem por WhatsApp"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3" />

        <div className="flex items-start justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-emerald-700" />
              Enviar Mensagem no WhatsApp
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {parcel.recipientName} · {parcel.unit} · {parcel.platform}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            aria-label="Fechar janela de WhatsApp"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Número do WhatsApp do Morador (com DDD) *
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              maxLength={30}
              placeholder="(11) 99999-9999"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-700">
                Mensagem para o Morador
              </label>
              <button
                type="button"
                onClick={handleCopy}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 py-1 px-2 rounded-lg hover:bg-slate-100"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    Copiada
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copiar texto
                  </>
                )}
              </button>
            </div>
            <textarea
              rows={6}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={1000}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-600"
              required
            />
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          {result && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5">
              <p className="text-xs font-semibold text-emerald-950">
                {result.mode === 'cloud_api'
                  ? 'Mensagem enviada automaticamente pela API do WhatsApp e registrada no histórico.'
                  : 'Envio registrado no histórico! Clique abaixo para abrir a conversa com a mensagem pronta no WhatsApp.'}
              </p>
              <a
                href={result.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors inline-flex items-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                Abrir conversa no WhatsApp
              </a>
            </div>
          )}
        </div>

        <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          {directPreviewUrl && !result ? (
            <a
              href={directPreviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-emerald-800 hover:underline inline-flex items-center gap-1"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Abrir link direto
            </a>
          ) : (
            <span className="text-xs text-slate-500">
              O envio fica salvo na linha do tempo.
            </span>
          )}

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-100"
            >
              Fechar
            </button>
            <button
              type="submit"
              disabled={sending}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-50 transition-colors inline-flex items-center gap-2"
            >
              {sending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Enviando...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Enviar e Registrar
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
