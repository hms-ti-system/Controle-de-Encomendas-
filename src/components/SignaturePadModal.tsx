import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Eraser, PenTool, Upload, X } from 'lucide-react';
import { compressImageToDataUrl } from '../lib/utils';
import type { Parcel } from '../types/parcel';
import { CameraModal } from './CameraModal';

interface SignaturePadModalProps {
  parcel: Parcel | null;
  defaultReceiverName: string;
  onClose: () => void;
  onConfirm: (data: {
    receiverName: string;
    signatureDataUrl: string;
    handoverPhotoDataUrl?: string;
  }) => Promise<void>;
}

export const SignaturePadModal: React.FC<SignaturePadModalProps> = ({
  parcel,
  defaultReceiverName,
  onClose,
  onConfirm,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isDrawingRef = useRef(false);

  const [receiverName, setReceiverName] = useState(defaultReceiverName);
  const [hasStroke, setHasStroke] = useState(false);
  const [handoverPhoto, setHandoverPhoto] = useState<string>('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!parcel) return;
    setReceiverName(defaultReceiverName || parcel.recipientName);
    setHasStroke(false);
    setHandoverPhoto('');
    setErrorMsg('');

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, [parcel, defaultReceiverName]);

  if (!parcel) return null;

  const getCoordinates = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getCoordinates(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    isDrawingRef.current = true;
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoordinates(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageToDataUrl(file, 800, 0.65);
    setHandoverPhoto(compressed);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!receiverName.trim()) {
      setErrorMsg('Informe o nome completo de quem está retirando a encomenda.');
      return;
    }
    if (!hasStroke) {
      setErrorMsg('Peça ao morador para assinar na área em branco acima.');
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const signatureDataUrl = canvas.toDataURL('image/png');

    setSubmitting(true);
    try {
      await onConfirm({
        receiverName: receiverName.trim(),
        signatureDataUrl,
        handoverPhotoDataUrl: handoverPhoto || undefined,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Erro ao salvar assinatura. Tente novamente.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Assinatura de Recebimento"
      >
        <form
          onSubmit={handleSubmit}
          className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[95vh] flex flex-col"
        >
          <div className="sm:hidden w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3" />

          <div className="flex items-start justify-between px-5 py-4 border-b border-slate-200">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Confirmar Recebimento na Tela
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {parcel.platform} · {parcel.unit} · Remetente: {parcel.senderName}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              aria-label="Fechar janela de assinatura"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 space-y-4 overflow-y-auto">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Nome completo de quem está recebendo
              </label>
              <input
                type="text"
                value={receiverName}
                onChange={(e) => setReceiverName(e.target.value)}
                maxLength={120}
                placeholder="Ex: Mariana Silva"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                  <PenTool className="w-3.5 h-3.5 text-slate-500" />
                  Assinatura do morador (use o dedo ou mouse)
                </label>
                <button
                  type="button"
                  onClick={handleClear}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 py-1 px-2 rounded-lg hover:bg-slate-100"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Limpar
                </button>
              </div>

              <div className="relative rounded-xl border-2 border-dashed border-slate-300 bg-white overflow-hidden">
                <canvas
                  ref={canvasRef}
                  width={600}
                  height={240}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={{ touchAction: 'none' }}
                  className="w-full h-44 cursor-crosshair block"
                />
                {!hasStroke && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <span className="text-xs text-slate-400">
                      Assine aqui dentro para confirmar a retirada
                    </span>
                  </div>
                )}
                <div className="pointer-events-none absolute bottom-5 left-6 right-6 border-b border-slate-200" />
              </div>
            </div>

            <div className="pt-1">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-slate-700">
                  Foto da entrega (opcional)
                </span>
                {handoverPhoto && (
                  <button
                    type="button"
                    onClick={() => setHandoverPhoto('')}
                    className="text-xs text-red-600 hover:underline"
                  >
                    Remover foto
                  </button>
                )}
              </div>

              {handoverPhoto ? (
                <img
                  src={handoverPhoto}
                  alt="Foto da entrega ao morador"
                  className="w-full h-32 object-cover rounded-xl border border-slate-200"
                />
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCameraOpen(true)}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-2"
                  >
                    <Camera className="w-4 h-4" />
                    Tirar foto agora
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-2"
                  >
                    <Upload className="w-4 h-4" />
                    Anexar foto
                  </button>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handlePhotoUpload}
              />
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {errorMsg}
              </div>
            )}
          </div>

          <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-100 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-50 transition-colors inline-flex items-center gap-2"
            >
              <Check className="w-4 h-4" />
              {submitting ? 'Registrando...' : 'Confirmar Entrega'}
            </button>
          </div>
        </form>
      </div>

      <CameraModal
        open={cameraOpen}
        title="Foto da Entrega ao Morador"
        subtitle="Registre o momento da entrega na portaria"
        onClose={() => setCameraOpen(false)}
        onCapture={(dataUrl) => setHandoverPhoto(dataUrl)}
      />
    </>
  );
};
