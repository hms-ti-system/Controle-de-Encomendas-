import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Bell,
  Camera,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileSignature,
  LogIn,
  LogOut,
  Package,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ParcelsListView } from './components/ParcelsListView';
import { ParcelTimelineDrawer } from './components/ParcelTimelineDrawer';
import { ReceiveParcelView } from './components/ReceiveParcelView';
import { ResidentMobileView } from './components/ResidentMobileView';
import { ResidentsView } from './components/ResidentsView';
import { SignaturePadModal } from './components/SignaturePadModal';
import { WhatsAppModal } from './components/WhatsAppModal';
import { auth, googleProvider } from './lib/firebase';
import {
  playNotificationChime,
  triggerMobileBrowserNotification,
} from './lib/utils';
import {
  checkIsStaffOrAdmin,
  confirmParcelDeliveryWithSignature,
  ensureUserProfile,
  markNotificationRead,
  requestResidentSignature,
  subscribeNotifications,
  subscribeParcels,
  subscribeResidents,
} from './services/parcelService';
import type {
  AppNotification,
  Parcel,
  Resident,
  UserProfile,
} from './types/parcel';

type NavTab = 'receive' | 'parcels' | 'mobile' | 'residents';

const HERO_IMAGE_PATH = '/src/assets/images/concierge_parcel_desk_1795894616900.jpg';

function AppShell() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isStaffUser, setIsStaffUser] = useState(false);
  const [authError, setAuthError] = useState('');
  const [showNewTabHint, setShowNewTabHint] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>('receive');
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [residents, setResidents] = useState<Resident[]>([]);

  const [selectedParcelId, setSelectedParcelId] = useState<string | null>(null);
  const [signatureParcel, setSignatureParcel] = useState<Parcel | null>(null);
  const [whatsappParcel, setWhatsappParcel] = useState<Parcel | null>(null);
  const [liveToast, setLiveToast] = useState<AppNotification | null>(null);

  const seenNotificationIdsRef = useRef<Set<string>>(new Set());
  const notificationsBootstrappedRef = useRef(false);

  const isEmbeddedWebView = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return /WhatsApp|FBAN|FBAV|Instagram|Line|; wv\)/i.test(navigator.userAgent);
  }, []);

  const isInIframe = useMemo(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  }, []);

  useEffect(() => {
    void getRedirectResult(auth).catch((err) => {
      const fbErr = err as { code?: string; message?: string };
      const code = fbErr?.code || '';
      if (code === 'auth/missing-initial-state' || code === 'auth/web-storage-unsupported') {
        setAuthError(
          'O navegador bloqueou cookies/armazenamento de terceiros para concluir o redirecionamento. Abra o aplicativo diretamente no Chrome ou Safari (fora de aba anônima ou app integrado).'
        );
        setShowNewTabHint(true);
      } else if (code) {
        setAuthError(
          `Não foi possível concluir o login por redirecionamento (${code}). Verifique se o domínio ${window.location.hostname} está autorizado no Firebase Authentication.`
        );
        setShowNewTabHint(true);
      }
    });

    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError('');
      if (!user || !user.email) {
        setProfile(null);
        setIsStaffUser(false);
        setParcels([]);
        setNotifications([]);
        setResidents([]);
        notificationsBootstrappedRef.current = false;
        seenNotificationIdsRef.current.clear();
        setAuthReady(true);
        return;
      }

      try {
        const email = user.email.toLowerCase();
        const staffFlag = await checkIsStaffOrAdmin(user.uid, email);
        const userProf = await ensureUserProfile(
          user.uid,
          user.displayName || email.split('@')[0],
          email,
          email === 'pgmisisredex@gmail.com'
        );
        setIsStaffUser(staffFlag || userProf.role === 'admin' || userProf.role === 'doorman');
        setProfile(userProf);
        setActiveTab(
          staffFlag || userProf.role === 'admin' || userProf.role === 'doorman'
            ? 'receive'
            : 'mobile'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao carregar perfil.';
        if (msg.includes('Missing or insufficient permissions')) {
          setAuthError('Permissão insuficiente ao carregar seu perfil no Firestore.');
        } else {
          setAuthError(msg);
        }
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser || !profile) return;

    const unsubParcels = subscribeParcels(
      isStaffUser,
      firebaseUser.uid,
      profile.email,
      setParcels
    );

    const unsubNotifs = subscribeNotifications(
      isStaffUser,
      firebaseUser.uid,
      profile.email,
      (items) => {
        setNotifications(items);

        if (!notificationsBootstrappedRef.current) {
          items.forEach((n) => seenNotificationIdsRef.current.add(n.id));
          notificationsBootstrappedRef.current = true;
          return;
        }

        const newlyArrived = items.find(
          (n) => !seenNotificationIdsRef.current.has(n.id) && !n.read
        );
        items.forEach((n) => seenNotificationIdsRef.current.add(n.id));

        if (newlyArrived) {
          setLiveToast(newlyArrived);
          playNotificationChime();
          triggerMobileBrowserNotification(newlyArrived.title, newlyArrived.message);
        }
      }
    );

    const unsubResidents = subscribeResidents(
      isStaffUser,
      firebaseUser.uid,
      profile.email,
      setResidents
    );

    return () => {
      unsubParcels();
      unsubNotifs();
      unsubResidents();
    };
  }, [authReady, firebaseUser, profile, isStaffUser]);

  const selectedParcel = useMemo(
    () => parcels.find((p) => p.id === selectedParcelId) || null,
    [parcels, selectedParcelId]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const handleGoogleLogin = async () => {
    if (loggingIn) return;
    setAuthError('');
    setShowNewTabHint(false);
    setLoggingIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const fbErr = err as { code?: string; message?: string };
      const code = fbErr?.code || '';
      const rawMsg = fbErr?.message || '';
      if (code === 'auth/popup-blocked') {
        setAuthError(
          'O navegador bloqueou a janela de login do Google. Tente o login por redirecionamento abaixo ou abra no Chrome/Safari.'
        );
        setShowNewTabHint(true);
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(
          'A janela de login foi fechada ou bloqueada antes da conclusão. No celular, tente o login por redirecionamento abaixo.'
        );
        setShowNewTabHint(true);
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Domínio atual (${window.location.hostname}) não autorizado no Firebase Authentication. Confira se esse endereço exato está listado em Domínios Autorizados (sem https://).`
        );
        setShowNewTabHint(true);
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError('O login com Google não está habilitado no Firebase Authentication.');
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Falha de rede ao conectar com o Google. Verifique sua internet e tente novamente.');
      } else if (code === 'auth/web-storage-unsupported' || code === 'auth/missing-initial-state') {
        setAuthError(
          'O navegador atual bloqueia cookies ou armazenamento necessários para o login Google. Tente abrir fora da aba anônima no Chrome ou Safari.'
        );
        setShowNewTabHint(true);
      } else {
        setAuthError(
          `Erro no login com Google (${code || 'desconhecido'})${rawMsg ? `: ${rawMsg}` : ''}`
        );
        setShowNewTabHint(true);
      }
    } finally {
      setLoggingIn(false);
    }
  };

  const handleRedirectLogin = async () => {
    if (loggingIn) return;
    if (isInIframe) {
      setAuthError(
        'O login por redirecionamento não funciona dentro de uma janela incorporada. Clique em "Abrir em nova aba" ao lado e faça login por lá.'
      );
      setShowNewTabHint(true);
      return;
    }
    setAuthError('');
    setLoggingIn(true);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      const fbErr = err as { code?: string; message?: string };
      setAuthError(
        `Falha ao redirecionar para o Google (${fbErr?.code || 'erro'}).`
      );
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
  };

  const handleRefreshProfile = async () => {
    if (!firebaseUser || !firebaseUser.email) return;
    const updated = await ensureUserProfile(
      firebaseUser.uid,
      firebaseUser.displayName || firebaseUser.email,
      firebaseUser.email,
      firebaseUser.email.toLowerCase() === 'pgmisisredex@gmail.com'
    );
    setProfile(updated);
  };

  const handleRequestSignature = async (parcel: Parcel) => {
    if (!profile) return;
    await requestResidentSignature(parcel, profile.name, profile.role);
  };

  const handleConfirmSignature = async (data: {
    receiverName: string;
    signatureDataUrl: string;
    handoverPhotoDataUrl?: string;
  }) => {
    if (!signatureParcel || !profile) return;
    await confirmParcelDeliveryWithSignature({
      parcel: signatureParcel,
      receiverName: data.receiverName,
      signatureDataUrl: data.signatureDataUrl,
      handoverPhotoDataUrl: data.handoverPhotoDataUrl,
      actorName: profile.name,
      actorRole: profile.role,
    });
  };

  const handleToastAction = async (notif: AppNotification) => {
    setLiveToast(null);
    if (!notif.read) {
      await markNotificationRead(notif.id);
    }
    const target = parcels.find((p) => p.id === notif.parcelId);
    if (target) {
      if (target.status !== 'delivered') {
        setSignatureParcel(target);
      } else {
        setSelectedParcelId(target.id);
      }
    } else {
      setActiveTab('mobile');
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-600">
          Carregando Portaria Express...
        </div>
      </div>
    );
  }

  // Signed-out Screen
  if (!firebaseUser || !profile) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 py-4">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-8">
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display">
              Portaria Express
            </span>
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <a href="#fluxo" className="hover:text-slate-900 whitespace-nowrap shrink-0">
                Recebimento
              </a>
              <a href="#fluxo" className="hover:text-slate-900 whitespace-nowrap shrink-0">
                Notificações
              </a>
              <a href="#fluxo" className="hover:text-slate-900 whitespace-nowrap shrink-0">
                Assinatura
              </a>
              <a href="#fluxo" className="hover:text-slate-900 whitespace-nowrap shrink-0">
                Auditoria
              </a>
            </nav>
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loggingIn}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <LogIn className="w-4 h-4" />
              {loggingIn ? 'Entrando...' : 'Entrar com Google'}
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 lg:py-14 flex flex-col justify-center gap-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-semibold text-blue-700">
                  Mercado Livre · Shopee · Amazon · Shein · Transportadoras
                </p>
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 text-balance leading-tight">
                  Controle completo de encomendas da portaria ao celular do morador
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                  Fotografe a etiqueta de envio na chegada, registre remetente e destinatário automaticamente, notifique o morador na hora e colete a assinatura digital na tela com fotos, datas e horários de cada movimentação.
                </p>
              </div>

              {isEmbeddedWebView && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  Você abriu o link dentro de um navegador integrado (WhatsApp/app). Para fazer login com o Google, toque no menu e escolha <strong>Abrir no navegador</strong> (Chrome ou Safari).
                </div>
              )}

              {authError && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 space-y-2.5">
                  <p>{authError}</p>
                  <p className="text-[11px] font-mono-tabular text-red-600">
                    Domínio atual: {typeof window !== 'undefined' ? window.location.hostname : ''}
                  </p>
                  {showNewTabHint && (
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={handleRedirectLogin}
                        disabled={loggingIn}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 transition-colors"
                      >
                        Tentar login por redirecionamento (celular)
                      </button>
                      <a
                        href={typeof window !== 'undefined' ? window.location.href : '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-semibold text-red-900 underline hover:text-red-700"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Abrir em nova aba
                      </a>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={loggingIn}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-50 transition-colors inline-flex items-center gap-2.5"
                >
                  <LogIn className="w-4 h-4" />
                  {loggingIn ? 'Conectando ao Google...' : 'Acessar Painel com Google'}
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-slate-200 bg-white min-h-[280px]">
              {!heroImgFailed ? (
                <img
                  src={HERO_IMAGE_PATH}
                  alt="Recepção de condomínio e sala organizada de encomendas"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full lg:h-full object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[280px] bg-slate-100 flex flex-col items-center justify-center p-8 text-center">
                  <Package className="w-10 h-10 text-slate-400 mb-3" />
                  <p className="text-sm font-semibold text-slate-800">
                    Portaria Express
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Gestão visual de encomendas e entregas residenciais
                  </p>
                </div>
              )}
            </div>
          </div>

          <section
            id="fluxo"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-200"
          >
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
              <Camera className="w-5 h-5 text-blue-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                01. Foto da Etiqueta
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                O porteiro fotografa a etiqueta e o sistema identifica remetente, destinatário e plataforma automaticamente.
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
              <Bell className="w-5 h-5 text-blue-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                02. Alerta Instantâneo
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Ao finalizar o cadastro, o morador recebe notificação imediata no celular com os dados da entrega.
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
              <FileSignature className="w-5 h-5 text-blue-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                03. Assinatura na Tela
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Na entrega, o morador assina diretamente na tela do celular para confirmar o recebimento.
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
              <ClipboardList className="w-5 h-5 text-blue-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                04. Histórico Auditável
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Data, hora exata e fotos de todas as movimentações ficam arquivadas automaticamente.
              </p>
            </div>
          </section>
        </main>
      </div>
    );
  }

  const navItems: { id: NavTab; label: string; icon: React.ReactNode; badge?: number }[] =
    isStaffUser
      ? [
          { id: 'receive', label: 'Receber', icon: <Camera className="w-4 h-4" /> },
          { id: 'parcels', label: 'Encomendas', icon: <Package className="w-4 h-4" /> },
          {
            id: 'mobile',
            label: 'Celular',
            icon: <Smartphone className="w-4 h-4" />,
            badge: unreadCount > 0 ? unreadCount : undefined,
          },
          { id: 'residents', label: 'Moradores', icon: <Users className="w-4 h-4" /> },
        ]
      : [
          {
            id: 'mobile',
            label: 'Meu Celular',
            icon: <Smartphone className="w-4 h-4" />,
            badge: unreadCount > 0 ? unreadCount : undefined,
          },
          { id: 'parcels', label: 'Encomendas', icon: <Package className="w-4 h-4" /> },
          { id: 'residents', label: 'Cadastro', icon: <Users className="w-4 h-4" /> },
        ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col pb-20 md:pb-8">
      {/* Strictly 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab(isStaffUser ? 'receive' : 'mobile');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display"
          >
            Portaria Express
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 border-b-2 ${
                  activeTab === item.id
                    ? 'border-blue-700 text-slate-900 font-semibold'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="text-xs font-mono-tabular text-blue-700 font-semibold">
                    ({item.badge})
                  </span>
                )}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair
          </button>
        </div>
      </header>

      {/* Instant Live Notification Toast Banner */}
      {liveToast && (
        <div className="fixed top-16 left-4 right-4 z-40 max-w-lg mx-auto">
          <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-2xl border border-slate-700 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <Bell className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold text-white">{liveToast.title}</p>
                <p className="text-xs text-slate-300 mt-0.5">{liveToast.message}</p>
                <button
                  type="button"
                  onClick={() => void handleToastAction(liveToast)}
                  className="mt-2.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-500 transition-colors inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Abrir e Assinar
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label="Fechar notificação"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main id="top" className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {activeTab === 'receive' && isStaffUser && (
          <ReceiveParcelView
            profile={profile}
            residents={residents}
            onParcelRegistered={(parcelId) => {
              setSelectedParcelId(parcelId);
            }}
          />
        )}

        {activeTab === 'parcels' && (
          <ParcelsListView
            parcels={parcels}
            canManageAsStaff={isStaffUser}
            onSelectParcel={(p) => setSelectedParcelId(p.id)}
            onOpenSignaturePad={(p) => setSignatureParcel(p)}
            onRequestSignature={handleRequestSignature}
            onOpenWhatsApp={(p) => setWhatsappParcel(p)}
            onGoToReceive={isStaffUser ? () => setActiveTab('receive') : undefined}
          />
        )}

        {activeTab === 'mobile' && (
          <ResidentMobileView
            profile={profile}
            parcels={parcels}
            notifications={notifications}
            isStaffUser={isStaffUser}
            onSelectParcel={(p) => setSelectedParcelId(p.id)}
            onOpenSignaturePad={(p) => setSignatureParcel(p)}
            onProfileUpdated={handleRefreshProfile}
          />
        )}

        {activeTab === 'residents' && (
          <ResidentsView residents={residents} canManageAsStaff={isStaffUser} />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (under 15% sticky height cap) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-flow-col auto-cols-fr h-16"
        aria-label="Navegação principal"
      >
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              activeTab === item.id ? 'text-blue-700 font-semibold' : 'text-slate-600'
            }`}
          >
            {item.icon}
            <span className="truncate max-w-full px-1">{item.label}</span>
            {item.badge !== undefined && (
              <span className="absolute top-2 right-1/4 text-[10px] font-mono-tabular font-bold text-blue-700">
                {item.badge}
              </span>
            )}
          </button>
        ))}
      </nav>

      {/* Parcel Audit Timeline Drawer */}
      <ParcelTimelineDrawer
        parcel={selectedParcel}
        canManageAsStaff={isStaffUser}
        onClose={() => setSelectedParcelId(null)}
        onRequestSignature={handleRequestSignature}
        onOpenSignaturePad={(p) => setSignatureParcel(p)}
        onOpenWhatsApp={(p) => setWhatsappParcel(p)}
      />

      {/* Touch Signature Pad Modal */}
      <SignaturePadModal
        parcel={signatureParcel}
        defaultReceiverName={signatureParcel?.recipientName || profile.name}
        onClose={() => setSignatureParcel(null)}
        onConfirm={handleConfirmSignature}
      />

      {/* WhatsApp Message Modal */}
      <WhatsAppModal
        parcel={whatsappParcel}
        profile={profile}
        residents={residents}
        onClose={() => setWhatsappParcel(null)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
