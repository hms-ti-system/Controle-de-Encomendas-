import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PLATFORMS = [
  'Mercado Livre',
  'Shopee',
  'Amazon',
  'Shein',
  'Magalu',
  'AliExpress',
  'Correios',
  'Jadlog',
  'Loggi',
  'Outra',
] as const;

interface LabelAnalysisBody {
  imageBase64?: string;
  mimeType?: string;
}

interface LabelExtractionResult {
  platform: string;
  senderName: string;
  recipientName: string;
  unit: string;
  trackingCode: string;
  confidence: string;
  summary: string;
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY não configurada no servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseDataUrl(input: string, fallbackMime?: string): { mimeType: string; data: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/.exec(input.trim());
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  if (fallbackMime && input.trim().length > 20) {
    return { mimeType: fallbackMime, data: input.trim() };
  }
  return null;
}

function getFirebaseWebApiKey(): string {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { apiKey?: string };
      return raw.apiKey || '';
    }
  } catch {
    // ignore
  }
  return '';
}

async function verifyFirebaseIdToken(authHeader?: string): Promise<{ uid: string; email: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;
  const apiKey = getFirebaseWebApiKey();
  if (!apiKey) return null;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.localId || !user.emailVerified) return null;
    return { uid: user.localId, email: user.email || '' };
  } catch {
    return null;
  }
}

function normalizeWhatsAppPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'portaria-express' });
  });

  app.get('/api/whatsapp/status', (_req: Request, res: Response) => {
    const configured = Boolean(
      process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
    );
    res.json({ configured });
  });

  app.post('/api/whatsapp/send', async (req: Request, res: Response) => {
    try {
      const caller = await verifyFirebaseIdToken(req.headers.authorization);
      if (!caller) {
        res.status(401).json({ error: 'Autenticação necessária para enviar mensagens.' });
        return;
      }

      const body = (req.body || {}) as { phone?: string; message?: string };
      const rawPhone = typeof body.phone === 'string' ? body.phone : '';
      const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';

      const normalizedPhone = normalizeWhatsAppPhone(rawPhone);
      if (normalizedPhone.length < 12 || normalizedPhone.length > 15) {
        res.status(400).json({
          error: 'Número de WhatsApp inválido. Informe DDD + número (ex: (11) 99999-9999).',
        });
        return;
      }

      if (!rawMessage || rawMessage.length > 1000) {
        res.status(400).json({ error: 'Mensagem inválida ou muito longa (máximo 1000 caracteres).' });
        return;
      }

      const waUrl = `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(rawMessage)}`;
      const token = process.env.WHATSAPP_ACCESS_TOKEN;
      const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

      if (!token || !phoneNumberId) {
        res.json({
          ok: true,
          mode: 'wa_link',
          normalizedPhone,
          waUrl,
        });
        return;
      }

      const graphRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: normalizedPhone,
            type: 'text',
            text: {
              preview_url: true,
              body: rawMessage,
            },
          }),
        }
      );

      if (!graphRes.ok) {
        const errPayload = await graphRes.text();
        console.error('Erro WhatsApp Cloud API:', errPayload);
        res.json({
          ok: true,
          mode: 'wa_link',
          normalizedPhone,
          waUrl,
          apiFallbackReason: 'Envio direto indisponível; use o link do WhatsApp Web.',
        });
        return;
      }

      const graphData = (await graphRes.json()) as {
        messages?: Array<{ id?: string }>;
      };

      res.json({
        ok: true,
        mode: 'cloud_api',
        normalizedPhone,
        messageId: graphData.messages?.[0]?.id || '',
        waUrl,
      });
    } catch (error) {
      console.error('Erro no envio WhatsApp:', error);
      res.status(500).json({ error: 'Erro ao preparar envio pelo WhatsApp.' });
    }
  });

  app.post('/api/analyze-label', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as LabelAnalysisBody;
      if (!body.imageBase64 || typeof body.imageBase64 !== 'string') {
        res.status(400).json({ error: 'Imagem da etiqueta não enviada.' });
        return;
      }

      const parsed = parseDataUrl(body.imageBase64, body.mimeType || 'image/jpeg');
      if (!parsed) {
        res.status(400).json({ error: 'Formato de imagem inválido. Envie PNG, JPEG ou WebP.' });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: parsed.mimeType,
                data: parsed.data,
              },
            },
            {
              text:
                'Analise esta foto de etiqueta de envio / encomenda brasileira (Mercado Livre, Shopee, Amazon, Shein, Magalu, AliExpress, Correios, Jadlog, Loggi, etc.). ' +
                'Extraia com precisão: plataforma/transportadora, nome do remetente (ou loja/vendedor), nome completo do destinatário, unidade/apartamento/bloco/casa se houver no endereço, e código de rastreio. ' +
                'Se algum campo não estiver legível na etiqueta, retorne string vazia "". Não invente dados.',
            },
          ],
        },
        config: {
          systemInstruction:
            'Você é um especialista em leitura OCR de etiquetas logísticas e de e-commerce no Brasil. ' +
            'Identifique corretamente REMETENTE (quem envia / loja) e DESTINATÁRIO (morador que vai receber). ' +
            'Identifique a plataforma pelos logotipos, prefixos de rastreio (ex: MLB/ML para Mercado Livre, BR/SPX para Shopee, AMZ para Amazon) ou transportadora.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              platform: {
                type: Type.STRING,
                enum: [...PLATFORMS],
                description: 'Plataforma de compra ou transportadora identificada.',
              },
              senderName: {
                type: Type.STRING,
                description: 'Nome do remetente ou loja vendedora.',
              },
              recipientName: {
                type: Type.STRING,
                description: 'Nome completo do destinatário na etiqueta.',
              },
              unit: {
                type: Type.STRING,
                description: 'Apartamento, bloco, casa ou complemento da unidade (ex: Apto 302 - Bloco B).',
              },
              trackingCode: {
                type: Type.STRING,
                description: 'Código de rastreio ou número do pedido impresso na etiqueta.',
              },
              confidence: {
                type: Type.STRING,
                enum: ['high', 'medium', 'low'],
                description: 'Nível de confiança da leitura.',
              },
              summary: {
                type: Type.STRING,
                description: 'Resumo curto em português do que foi lido na etiqueta.',
              },
            },
            required: ['platform', 'senderName', 'recipientName', 'unit', 'trackingCode', 'confidence', 'summary'],
          },
        },
      });

      const rawText = (response.text || '{}').trim();
      const extracted = JSON.parse(rawText) as Partial<LabelExtractionResult>;

      const platform = PLATFORMS.includes(extracted.platform as (typeof PLATFORMS)[number])
        ? (extracted.platform as string)
        : 'Outra';

      res.json({
        platform,
        senderName: String(extracted.senderName || '').slice(0, 140),
        recipientName: String(extracted.recipientName || '').slice(0, 140),
        unit: String(extracted.unit || '').slice(0, 40),
        trackingCode: String(extracted.trackingCode || '').slice(0, 80),
        confidence: extracted.confidence || 'medium',
        summary: String(extracted.summary || 'Etiqueta analisada com sucesso.').slice(0, 200),
      });
    } catch (error) {
      console.error('Erro ao analisar etiqueta:', error);
      const message =
        error instanceof Error ? error.message : 'Falha ao processar a imagem da etiqueta.';
      res.status(500).json({
        error: 'Não foi possível ler a etiqueta automaticamente. Verifique a nitidez da foto ou preencha os campos manualmente.',
        details: message,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*all', (_req: Request, res: Response) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build não encontrado.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Portaria Express rodando em http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Erro fatal ao iniciar servidor:', err);
  process.exit(1);
});
