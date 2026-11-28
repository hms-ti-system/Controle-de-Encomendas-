import type { Timestamp } from 'firebase/firestore';

export function generateId(prefix = 'id'): string {
  const randomPart =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${randomPart}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function formatDateTimeBR(ts: Timestamp | Date | null | undefined): string {
  if (!ts) return 'Agora';
  const date = ts instanceof Date ? ts : typeof ts.toDate === 'function' ? ts.toDate() : null;
  if (!date) return 'Agora';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

export function formatShortDateBR(ts: Timestamp | Date | null | undefined): string {
  if (!ts) return 'Agora';
  const date = ts instanceof Date ? ts : typeof ts.toDate === 'function' ? ts.toDate() : null;
  if (!date) return 'Agora';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export async function compressImageToDataUrl(
  source: File | Blob | string,
  maxDimension = 920,
  quality = 0.68
): Promise<string> {
  const img = new Image();
  img.crossOrigin = 'anonymous';

  const objectUrl =
    typeof source === 'string' ? source : URL.createObjectURL(source);

  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Falha ao carregar imagem para compressão.'));
      img.src = objectUrl;
    });

    let { width, height } = img;
    if (width > maxDimension || height > maxDimension) {
      if (width > height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível.');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    // Ensure strict compliance with <= 350KB Firestore media rule
    if (dataUrl.length > 320000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.48);
    }
    return dataUrl;
  } finally {
    if (typeof source !== 'string') {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

export function playNotificationChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [587.33, 880]; // D5 -> A5 crisp doorbell chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.38);
    });
  } catch {
    // Ignore autoplay audio blocks silently
  }

  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([180, 90, 220]);
    }
  } catch {
    // Ignore unsupported vibration
  }
}

export function triggerMobileBrowserNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        tag: `portaria-${Date.now()}`,
      });
    } catch {
      // Ignore restricted iframe notification constructors
    }
  }
}

export function getStatusLabel(status: string): string {
  switch (status) {
    case 'waiting_pickup':
      return 'Aguardando Retirada';
    case 'awaiting_signature':
      return 'Aguardando Assinatura';
    case 'delivered':
      return 'Entregue';
    default:
      return status;
  }
}

export function normalizeWhatsAppDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

export function buildParcelWhatsAppMessage(params: {
  recipientName: string;
  unit: string;
  platform: string;
  senderName: string;
  trackingCode?: string;
  appUrl?: string;
}): string {
  const trackingLine = params.trackingCode
    ? `\nCódigo de rastreio: ${params.trackingCode}`
    : '';
  const linkLine = params.appUrl
    ? `\n\nAcesse o painel para ver a foto da etiqueta e assinar o recebimento:\n${params.appUrl}`
    : '';
  return (
    `Olá, ${params.recipientName}! 📦\n` +
    `Sua encomenda da *${params.platform}* chegou na portaria para *${params.unit}*.\n` +
    `Remetente: ${params.senderName}` +
    trackingLine +
    linkLine
  );
}

export function buildWhatsAppDirectUrl(phone: string, message: string): string {
  const normalized = normalizeWhatsAppDigits(phone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

