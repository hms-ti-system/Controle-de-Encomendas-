import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  FileImage,
  Loader2,
  MessageCircle,
  ScanLine,
  Send,
  Upload,
} from 'lucide-react';
import {
  buildParcelWhatsAppMessage,
  buildWhatsAppDirectUrl,
  compressImageToDataUrl,
} from '../lib/utils';
import {
  registerParcelWithNotification,
  sendParcelWhatsAppMessage,
} from '../services/parcelService';
import {
  PLATFORMS,
  type LabelExtractionResult,
  type PlatformType,
  type Resident,
  type UserProfile,
} from '../types/parcel';
import { CameraModal } from './CameraModal';

interface ReceiveParcelViewProps {
  profile: UserProfile;
  residents: Resident[];
  onParcelRegistered: (parcelId: string) => void;
}

const SAMPLE_LABEL_PATH = '/src/assets/images/sample_shipping_label_1795894616178.jpg';

export const ReceiveParcelView: React.FC<ReceiveParcelViewProps> = ({
  profile,
  residents,
  onParcelRegistered,
}) => {
  const labelFileRef = useRef<HTMLInputElement | null>(null);
  const packageFileRef = useRef<HTMLInputElement | null>(null);

  const [cameraTarget, setCameraTarget] = useState<'label' | 'package' | null>(null);
  const [labelPhoto, setLabelPhoto] = useState<string>('');
  const [packagePhoto, setPackagePhoto] = useState<string>('');

  const [analyzing, setAnalyzing] = useState(false);
  const [analysisSummary, setAnalysisSummary] = useState('');
  const [analysisError, setAnalysisError] = useState('');

  const [platform, setPlatform] = useState<PlatformType>('Mercado Livre');
  const [senderName, setSenderName] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [unit, setUnit] = useState('');
  const [trackingCode, setTrackingCode] = useState('');
  const [residentUid, setResidentUid] = useState('');
  const [residentEmail, setResidentEmail] = useState('');
  const [residentPhone, setResidentPhone] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [successInfo, setSuccessInfo] = useState<{
    parcelId: string;
    recipient: string;
    unit: string;
    whatsappMode?: 'cloud_api' | 'wa_link';
    waUrl?: string;
  } | null>(null);

  const matchResidentAutomatically = (detectedName: string, detectedUnit: string) => {
    const cleanName = detectedName.trim().toLowerCase();
    const cleanUnit = detectedUnit.trim().toLowerCase().replace(/[^a-z0-9]/g, '');

    const matched = residents.find((r) => {
      const rUnit = r.unit.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      const rName = r.name.trim().toLowerCase();
      if (cleanUnit && rUnit && (rUnit === cleanUnit || cleanUnit.includes(rUnit) || rUnit.includes(cleanUnit))) {
        return true;
      }
      if (cleanName && rName && (rName.includes(cleanName) || cleanName.includes(rName))) {
        return true;
      }
      return false;
    });

    if (matched) {
      setResidentUid(matched.linkedUid || '');
      setResidentEmail(matched.email || '');
      setResidentPhone(matched.phone || '');
      if (!detectedUnit && matched.unit) {
        setUnit(matched.unit);
      }
    }
  };

  const processLabelImage = async (dataUrl: string) => {
    setLabelPhoto(dataUrl);
    setAnalyzing(true);
    setAnalysisError('');
    setAnalysisSummary('');
    setSuccessInfo(null);

    try {
      const res = await fetch('/api/analyze-label', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: dataUrl }),
      });

      const payload = (await res.json()) as LabelExtractionResult & { error?: string };
      if (!res.ok) {
        throw new Error(payload.error || 'Falha na leitura automática da etiqueta.');
      }

      if (payload.platform) setPlatform(payload.platform);
      if (payload.senderName) setSenderName(payload.senderName);
      if (payload.recipientName) setRecipientName(payload.recipientName);
      if (payload.unit) setUnit(payload.unit);
      if (payload.trackingCode) setTrackingCode(payload.trackingCode);
      setAnalysisSummary(payload.summary || 'Dados da etiqueta preenchidos automaticamente.');

      matchResidentAutomatically(payload.recipientName || '', payload.unit || '');
    } catch (err) {
      setAnalysisError(
        err instanceof Error
          ? err.message
          : 'Não foi possível ler a etiqueta automaticamente. Preencha manualmente.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleLabelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageToDataUrl(file, 960, 0.72);
    await processLabelImage(compressed);
    e.target.value = '';
  };

  const handlePackageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageToDataUrl(file, 860, 0.68);
    setPackagePhoto(compressed);
    e.target.value = '';
  };

  const handleUseSampleLabel = async () => {
    setAnalyzing(true);
    setAnalysisError('');
    try {
      const compressed = await compressImageToDataUrl(SAMPLE_LABEL_PATH, 960, 0.74);
      await processLabelImage(compressed);
    } catch {
      setAnalyzing(false);
      setAnalysisError('Não foi possível carregar a etiqueta de exemplo.');
    }
  };

  const handleSelectResident = (residentId: string) => {
    const found = residents.find((r) => r.id === residentId);
    if (!found) return;
    setRecipientName(found.name);
    setUnit(found.unit);
    setResidentUid(found.linkedUid || '');
    setResidentEmail(found.email || '');
    setResidentPhone(found.phone || '');
  };

  const handleResetForm = () => {
    setLabelPhoto('');
    setPackagePhoto('');
    setSenderName('');
    setRecipientName('');
    setUnit('');
    setTrackingCode('');
    setResidentUid('');
    setResidentEmail('');
    setResidentPhone('');
    setNotes('');
    setAnalysisSummary('');
    setAnalysisError('');
    setSubmitError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setSuccessInfo(null);

    if (!labelPhoto) {
      setSubmitError('Tire ou envie uma foto da etiqueta de envio antes de finalizar.');
      return;
    }
    if (!senderName.trim() || !recipientName.trim() || !unit.trim()) {
      setSubmitError('Preencha remetente, destinatário e unidade/apartamento.');
      return;
    }

    setSubmitting(true);
    try {
      const cleanResidentUid = residentUid || (residentEmail.trim() ? '' : profile.uid);
      const cleanResidentEmail = residentEmail.trim() || profile.email;
      const cleanPhone = residentPhone.trim();

      const parcelId = await registerParcelWithNotification({
        platform,
        senderName,
        recipientName,
        unit,
        trackingCode,
        notes,
        labelPhotoDataUrl: labelPhoto,
        packagePhotoDataUrl: packagePhoto || undefined,
        residentUid: cleanResidentUid,
        residentEmail: cleanResidentEmail,
        residentPhone: cleanPhone,
        actorName: profile.name,
        actorRole: profile.role,
      });

      let whatsappMode: 'cloud_api' | 'wa_link' | undefined;
      let waUrl: string | undefined;

      if (cleanPhone.replace(/\D/g, '').length >= 10) {
        const waMsg = buildParcelWhatsAppMessage({
          recipientName: recipientName.trim(),
          unit: unit.trim(),
          platform,
          senderName: senderName.trim(),
          trackingCode: trackingCode.trim(),
          appUrl: typeof window !== 'undefined' ? window.location.origin : '',
        });
        waUrl = buildWhatsAppDirectUrl(cleanPhone, waMsg);
        try {
          const dispatch = await sendParcelWhatsAppMessage({
            parcel: {
              id: parcelId,
              platform,
              senderName: senderName.trim(),
              recipientName: recipientName.trim(),
              unit: unit.trim(),
              trackingCode: trackingCode.trim(),
              notes: notes.trim(),
              status: 'waiting_pickup',
              labelPhotoId: 'temp',
              packagePhotoId: '',
              deliveryPhotoId: '',
              signaturePhotoId: '',
              residentUid: cleanResidentUid,
              residentEmail: cleanResidentEmail,
              residentPhone: cleanPhone,
              registeredByUid: profile.uid,
              registeredByName: profile.name,
              receivedByName: '',
              movementCount: 1,
              createdAt: null,
              updatedAt: null,
            },
            phone: cleanPhone,
            message: waMsg,
            actorName: profile.name,
            actorRole: profile.role,
          });
          whatsappMode = dispatch.mode;
          waUrl = dispatch.waUrl;
        } catch {
          whatsappMode = 'wa_link';
        }
      }

      setSuccessInfo({
        parcelId,
        recipient: recipientName.trim(),
        unit: unit.trim(),
        whatsappMode,
        waUrl,
      });
      handleResetForm();
      onParcelRegistered(parcelId);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Erro ao finalizar cadastro da encomenda.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 text-balance">
            Recebimento na Portaria
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Fotografe a etiqueta de envio para extrair remetente e destinatário automaticamente e notificar o morador no celular.
          </p>
        </div>

        <button
          type="button"
          onClick={handleUseSampleLabel}
          disabled={analyzing}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <FileImage className="w-4 h-4 text-blue-700" />
          Testar com Etiqueta de Exemplo
        </button>
      </div>

      {successInfo && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-emerald-950">
                {successInfo.whatsappMode === 'cloud_api'
                  ? 'Encomenda registrada, morador notificado e WhatsApp enviado'
                  : 'Encomenda registrada e morador notificado instantaneamente'}
              </p>
              <p className="text-xs text-emerald-800 mt-0.5">
                Destinatário: {successInfo.recipient} ({successInfo.unit}) · Foto da etiqueta, data e hora gravadas no histórico.
              </p>
            </div>
          </div>

          {successInfo.waUrl && successInfo.whatsappMode !== 'cloud_api' && (
            <a
              href={successInfo.waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              Enviar no WhatsApp
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Column: Camera & Label Photo Capture */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                1. Foto da Etiqueta de Envio
              </h2>
              {labelPhoto && (
                <button
                  type="button"
                  onClick={() => setLabelPhoto('')}
                  className="text-xs text-slate-500 hover:text-slate-900"
                >
                  Trocar foto
                </button>
              )}
            </div>

            {labelPhoto ? (
              <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                <img
                  src={labelPhoto}
                  alt="Etiqueta de envio fotografada"
                  className="w-full max-h-72 object-contain mx-auto"
                />
                {analyzing && (
                  <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-[2px] flex flex-col items-center justify-center text-white p-4 text-center">
                    <Loader2 className="w-7 h-7 animate-spin mb-2" />
                    <p className="text-sm font-semibold">Lendo etiqueta automaticamente...</p>
                    <p className="text-xs text-slate-300 mt-1">
                      Extraindo plataforma, remetente, destinatário e unidade
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center flex flex-col items-center justify-center min-h-[240px]">
                <ScanLine className="w-9 h-9 text-slate-400 mb-3" />
                <p className="text-sm font-semibold text-slate-800">
                  Capture a etiqueta da caixa ou pacote
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-xs">
                  Compatível com Mercado Livre, Shopee, Amazon, Shein, Magalu e transportadoras.
                </p>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCameraTarget('label')}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors inline-flex items-center gap-2"
                  >
                    <Camera className="w-4 h-4" />
                    Abrir Câmera
                  </button>
                  <button
                    type="button"
                    onClick={() => labelFileRef.current?.click()}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-100 transition-colors inline-flex items-center gap-2"
                  >
                    <Upload className="w-4 h-4" />
                    Enviar Foto
                  </button>
                </div>
              </div>
            )}

            <input
              ref={labelFileRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={handleLabelFileChange}
            />

            {analysisSummary && !analyzing && (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
                <span className="font-semibold">Leitura automática:</span> {analysisSummary}
              </div>
            )}

            {analysisError && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                {analysisError}
              </div>
            )}
          </div>

          {/* Optional extra package photo */}
          <div className="mt-5 pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-700">
                Foto da Caixa / Avaria (opcional)
              </span>
              {packagePhoto && (
                <button
                  type="button"
                  onClick={() => setPackagePhoto('')}
                  className="text-xs text-red-600 hover:underline"
                >
                  Remover
                </button>
              )}
            </div>

            {packagePhoto ? (
              <img
                src={packagePhoto}
                alt="Foto adicional da caixa"
                className="w-full h-28 object-cover rounded-xl border border-slate-200"
              />
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCameraTarget('package')}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Fotografar caixa
                </button>
                <button
                  type="button"
                  onClick={() => packageFileRef.current?.click()}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Anexar imagem
                </button>
              </div>
            )}

            <input
              ref={packageFileRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={handlePackageFileChange}
            />
          </div>
        </div>

        {/* Right Column: Extracted Fields & Notification Dispatch */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between space-y-5"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                2. Dados da Encomenda e Destinatário
              </h2>
              {residents.length > 0 && (
                <select
                  aria-label="Selecionar morador cadastrado"
                  onChange={(e) => handleSelectResident(e.target.value)}
                  defaultValue=""
                  className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="" disabled>
                    Puxar morador cadastrado...
                  </option>
                  {residents.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.unit} — {r.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Platform selector */}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Plataforma / Transportadora
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PLATFORMS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPlatform(p)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      platform === p
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nome do Remetente (Loja / Vendedor) *
                </label>
                <input
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  maxLength={140}
                  placeholder="Ex: Loja Tech Brasil - SP"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nome do Destinatário (Morador) *
                </label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  maxLength={140}
                  placeholder="Ex: Mariana Silva"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Unidade / Apartamento / Bloco *
                </label>
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  maxLength={40}
                  placeholder="Ex: Apto 302 - Bloco B"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Código de Rastreio
                </label>
                <input
                  type="text"
                  value={trackingCode}
                  onChange={(e) => setTrackingCode(e.target.value)}
                  maxLength={80}
                  placeholder="Ex: MLB482910482BR"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  WhatsApp do Morador
                </label>
                <input
                  type="tel"
                  value={residentPhone}
                  onChange={(e) => setResidentPhone(e.target.value)}
                  maxLength={30}
                  placeholder="(11) 99999-9999"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  E-mail do Morador
                </label>
                <input
                  type="email"
                  value={residentEmail}
                  onChange={(e) => setResidentEmail(e.target.value)}
                  maxLength={120}
                  placeholder={profile.email}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Observações da Portaria
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={400}
                  placeholder="Ex: Caixa grande, prateleira B2"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </div>

          {submitError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {submitError}
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Data, hora e fotos são gravadas automaticamente no registro da encomenda.
            </p>
            <button
              type="submit"
              disabled={submitting || analyzing}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Finalizando...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Finalizar Cadastro e Notificar
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      <CameraModal
        open={cameraTarget !== null}
        title={
          cameraTarget === 'label'
            ? 'Fotografar Etiqueta de Envio'
            : 'Fotografar Caixa / Embalagem'
        }
        subtitle={
          cameraTarget === 'label'
            ? 'Enquadre o remetente, destinatário e código de rastreio'
            : 'Registre as condições da embalagem no recebimento'
        }
        onClose={() => setCameraTarget(null)}
        onCapture={(dataUrl) => {
          if (cameraTarget === 'label') {
            void processLabelImage(dataUrl);
          } else {
            setPackagePhoto(dataUrl);
          }
        }}
      />
    </div>
  );
};
