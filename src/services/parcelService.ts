import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { generateId } from '../lib/utils';
import type {
  AppNotification,
  MediaKind,
  Parcel,
  ParcelMedia,
  ParcelMovement,
  PlatformType,
  Resident,
  StaffMember,
  UserProfile,
  UserRole,
} from '../types/parcel';

export async function ensureUserProfile(
  uid: string,
  name: string,
  email: string,
  isBootstrappedAdmin: boolean
): Promise<UserProfile> {
  const userRef = doc(db, 'users', uid);
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    let role: UserRole = 'resident';
    if (isBootstrappedAdmin) {
      role = 'admin';
    } else {
      try {
        const staffSnap = await getDoc(doc(db, 'staff', uid));
        if (staffSnap.exists() && (staffSnap.data() as StaffMember).active) {
          role = 'doorman';
        }
      } catch {
        // Default to resident if no staff record
      }
    }

    const cleanName = (name || email.split('@')[0] || 'Usuário').trim().slice(0, 120);
    const cleanEmail = email.trim().toLowerCase().slice(0, 120);

    const payload = {
      uid,
      name: cleanName,
      email: cleanEmail,
      unit: '',
      role,
      phone: '',
      pushEnabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userRef, payload);
    const createdSnap = await getDoc(userRef);
    return createdSnap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserUnitProfile(
  uid: string,
  data: { name: string; unit: string; phone: string; pushEnabled: boolean }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      name: data.name.trim().slice(0, 120),
      unit: data.unit.trim().slice(0, 40),
      phone: data.phone.trim().slice(0, 30),
      pushEnabled: Boolean(data.pushEnabled),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function checkIsStaffOrAdmin(uid: string, email: string): Promise<boolean> {
  if (email.trim().toLowerCase() === 'pgmisisredex@gmail.com') return true;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    if (adminSnap.exists()) return true;
  } catch {
    // ignore
  }
  try {
    const staffSnap = await getDoc(doc(db, 'staff', uid));
    if (staffSnap.exists() && (staffSnap.data() as StaffMember).active) return true;
  } catch {
    // ignore
  }
  return false;
}

export function subscribeParcels(
  isStaffUser: boolean,
  userUid: string,
  userEmail: string,
  onData: (parcels: Parcel[]) => void
): Unsubscribe {
  const path = 'parcels';
  if (isStaffUser) {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'));
    return onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as Parcel);
        onData(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );
  }

  // Resident view: subscribe matching residentUid or residentEmail
  const normalizedEmail = userEmail.trim().toLowerCase();
  const byUidMap = new Map<string, Parcel>();
  const byEmailMap = new Map<string, Parcel>();

  const emitMerged = () => {
    const merged = new Map<string, Parcel>([...byEmailMap, ...byUidMap]);
    const sorted = Array.from(merged.values()).sort((a, b) => {
      const ta = a.createdAt?.toMillis?.() ?? 0;
      const tb = b.createdAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
    onData(sorted);
  };

  const unsubUid = onSnapshot(
    query(collection(db, path), where('residentUid', '==', userUid)),
    (snapshot) => {
      byUidMap.clear();
      snapshot.docs.forEach((d) => byUidMap.set(d.id, d.data() as Parcel));
      emitMerged();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );

  let unsubEmail: Unsubscribe = () => {};
  if (normalizedEmail) {
    unsubEmail = onSnapshot(
      query(collection(db, path), where('residentEmail', '==', normalizedEmail)),
      (snapshot) => {
        byEmailMap.clear();
        snapshot.docs.forEach((d) => byEmailMap.set(d.id, d.data() as Parcel));
        emitMerged();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );
  }

  return () => {
    unsubUid();
    unsubEmail();
  };
}

export function subscribeNotifications(
  isStaffUser: boolean,
  userUid: string,
  userEmail: string,
  onData: (items: AppNotification[]) => void
): Unsubscribe {
  const path = 'notifications';
  if (isStaffUser) {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'));
    return onSnapshot(
      q,
      (snapshot) => {
        onData(snapshot.docs.map((d) => d.data() as AppNotification));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );
  }

  const normalizedEmail = userEmail.trim().toLowerCase();
  const byUidMap = new Map<string, AppNotification>();
  const byEmailMap = new Map<string, AppNotification>();

  const emitMerged = () => {
    const merged = new Map<string, AppNotification>([...byEmailMap, ...byUidMap]);
    const sorted = Array.from(merged.values()).sort((a, b) => {
      const ta = a.createdAt?.toMillis?.() ?? 0;
      const tb = b.createdAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
    onData(sorted);
  };

  const unsubUid = onSnapshot(
    query(collection(db, path), where('residentUid', '==', userUid)),
    (snapshot) => {
      byUidMap.clear();
      snapshot.docs.forEach((d) => byUidMap.set(d.id, d.data() as AppNotification));
      emitMerged();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );

  let unsubEmail: Unsubscribe = () => {};
  if (normalizedEmail) {
    unsubEmail = onSnapshot(
      query(collection(db, path), where('residentEmail', '==', normalizedEmail)),
      (snapshot) => {
        byEmailMap.clear();
        snapshot.docs.forEach((d) => byEmailMap.set(d.id, d.data() as AppNotification));
        emitMerged();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );
  }

  return () => {
    unsubUid();
    unsubEmail();
  };
}

export function subscribeResidents(
  isStaffUser: boolean,
  userUid: string,
  userEmail: string,
  onData: (residents: Resident[]) => void
): Unsubscribe {
  const path = 'residents';
  if (isStaffUser) {
    const q = query(collection(db, path), orderBy('unit', 'asc'));
    return onSnapshot(
      q,
      (snapshot) => {
        onData(snapshot.docs.map((d) => d.data() as Resident));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );
  }

  const normalizedEmail = userEmail.trim().toLowerCase();
  const q = normalizedEmail
    ? query(collection(db, path), where('email', '==', normalizedEmail))
    : query(collection(db, path), where('linkedUid', '==', userUid));

  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as Resident));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeParcelMovements(
  parcelId: string,
  onData: (movements: ParcelMovement[]) => void
): Unsubscribe {
  const path = `parcels/${parcelId}/movements`;
  const q = query(collection(db, path), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as ParcelMovement));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function fetchParcelMedia(mediaId: string): Promise<ParcelMedia | null> {
  if (!mediaId) return null;
  const path = `parcelMedia/${mediaId}`;
  try {
    const snap = await getDoc(doc(db, 'parcelMedia', mediaId));
    return snap.exists() ? (snap.data() as ParcelMedia) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface RegisterParcelInput {
  platform: PlatformType;
  senderName: string;
  recipientName: string;
  unit: string;
  trackingCode: string;
  notes: string;
  labelPhotoDataUrl: string;
  packagePhotoDataUrl?: string;
  residentUid: string;
  residentEmail: string;
  residentPhone?: string;
  actorName: string;
  actorRole: UserRole;
}

export async function registerParcelWithNotification(
  input: RegisterParcelInput
): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Usuário não autenticado.');

  const parcelId = generateId('prc');
  const labelPhotoId = generateId('med');
  const packagePhotoId = input.packagePhotoDataUrl ? generateId('med') : '';
  const movementId1 = generateId('mov');
  const notificationId = generateId('ntf');

  const cleanResidentEmail = input.residentEmail.trim().toLowerCase().slice(0, 120);
  const cleanResidentPhone = (input.residentPhone || '').trim().slice(0, 30);
  const cleanResidentUid = input.residentUid.trim().slice(0, 128);
  const cleanSender = input.senderName.trim().slice(0, 140);
  const cleanRecipient = input.recipientName.trim().slice(0, 140);
  const cleanUnit = input.unit.trim().slice(0, 40);
  const cleanTracking = input.trackingCode.trim().slice(0, 80);
  const cleanNotes = input.notes.trim().slice(0, 400);
  const cleanActor = input.actorName.trim().slice(0, 120) || 'Porteiro';

  const batch = writeBatch(db);

  // 1. Label photo media
  batch.set(doc(db, 'parcelMedia', labelPhotoId), {
    id: labelPhotoId,
    parcelId,
    kind: 'label' as MediaKind,
    dataUrl: input.labelPhotoDataUrl,
    ownerUid: user.uid,
    residentUid: cleanResidentUid,
    residentEmail: cleanResidentEmail,
    createdAt: serverTimestamp(),
  });

  // 2. Optional extra box photo
  if (packagePhotoId && input.packagePhotoDataUrl) {
    batch.set(doc(db, 'parcelMedia', packagePhotoId), {
      id: packagePhotoId,
      parcelId,
      kind: 'package' as MediaKind,
      dataUrl: input.packagePhotoDataUrl,
      ownerUid: user.uid,
      residentUid: cleanResidentUid,
      residentEmail: cleanResidentEmail,
      createdAt: serverTimestamp(),
    });
  }

  // 3. Parcel record
  batch.set(doc(db, 'parcels', parcelId), {
    id: parcelId,
    platform: input.platform,
    senderName: cleanSender,
    recipientName: cleanRecipient,
    unit: cleanUnit,
    trackingCode: cleanTracking,
    notes: cleanNotes,
    status: 'waiting_pickup',
    labelPhotoId,
    packagePhotoId,
    deliveryPhotoId: '',
    signaturePhotoId: '',
    residentUid: cleanResidentUid,
    residentEmail: cleanResidentEmail,
    residentPhone: cleanResidentPhone,
    registeredByUid: user.uid,
    registeredByName: cleanActor,
    receivedByName: '',
    movementCount: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 4. Initial audit movement with photo + auto server timestamp
  batch.set(doc(db, 'parcels', parcelId, 'movements', movementId1), {
    id: movementId1,
    parcelId,
    type: 'received',
    title: `Recebida na Portaria (${input.platform})`,
    description: `Etiqueta fotografada e registrada. Remetente: ${cleanSender}. Destinatário: ${cleanRecipient} (${cleanUnit}).`,
    actorUid: user.uid,
    actorName: cleanActor,
    actorRole: input.actorRole,
    photoId: labelPhotoId,
    signaturePhotoId: '',
    createdAt: serverTimestamp(),
  });

  // 5. Instant resident notification
  batch.set(doc(db, 'notifications', notificationId), {
    id: notificationId,
    parcelId,
    residentUid: cleanResidentUid,
    residentEmail: cleanResidentEmail,
    unit: cleanUnit,
    title: `Nova encomenda ${input.platform} na Portaria`,
    message: `Para ${cleanRecipient} (${cleanUnit}) · Remetente: ${cleanSender}. Disponível para retirada.`,
    platform: input.platform,
    type: 'parcel_arrived',
    read: false,
    createdByUid: user.uid,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return parcelId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `parcels/${parcelId}`);
  }
}

export async function requestResidentSignature(
  parcel: Parcel,
  actorName: string,
  actorRole: UserRole,
  handoverPhotoDataUrl?: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Usuário não autenticado.');

  const batch = writeBatch(db);
  const movementId = generateId('mov');
  const notificationId = generateId('ntf');
  const handoverPhotoId = handoverPhotoDataUrl ? generateId('med') : parcel.deliveryPhotoId;

  if (handoverPhotoDataUrl && handoverPhotoId) {
    batch.set(doc(db, 'parcelMedia', handoverPhotoId), {
      id: handoverPhotoId,
      parcelId: parcel.id,
      kind: 'handover' as MediaKind,
      dataUrl: handoverPhotoDataUrl,
      ownerUid: user.uid,
      residentUid: parcel.residentUid,
      residentEmail: parcel.residentEmail,
      createdAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'parcels', parcel.id), {
    status: 'awaiting_signature',
    deliveryPhotoId: handoverPhotoId || '',
    movementCount: parcel.movementCount + 1,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'parcels', parcel.id, 'movements', movementId), {
    id: movementId,
    parcelId: parcel.id,
    type: 'awaiting_signature',
    title: 'Entrega iniciada — Aguardando assinatura',
    description: `Solicitada confirmação de recebimento na tela do celular de ${parcel.recipientName}.`,
    actorUid: user.uid,
    actorName: actorName.trim().slice(0, 120) || 'Porteiro',
    actorRole,
    photoId: handoverPhotoId || '',
    signaturePhotoId: '',
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', notificationId), {
    id: notificationId,
    parcelId: parcel.id,
    residentUid: parcel.residentUid,
    residentEmail: parcel.residentEmail,
    unit: parcel.unit,
    title: `Assine para confirmar sua encomenda (${parcel.platform})`,
    message: `O porteiro iniciou a entrega da encomenda de ${parcel.senderName}. Toque para assinar na tela.`,
    platform: parcel.platform,
    type: 'signature_requested',
    read: false,
    createdByUid: user.uid,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `parcels/${parcel.id}`);
  }
}

export async function confirmParcelDeliveryWithSignature(params: {
  parcel: Parcel;
  receiverName: string;
  signatureDataUrl: string;
  handoverPhotoDataUrl?: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Usuário não autenticado.');

  const { parcel, receiverName, signatureDataUrl, handoverPhotoDataUrl, actorName, actorRole } =
    params;

  const batch = writeBatch(db);
  const signaturePhotoId = generateId('sig');
  const handoverPhotoId = handoverPhotoDataUrl ? generateId('med') : parcel.deliveryPhotoId;
  const movementId = generateId('mov');
  const notificationId = generateId('ntf');

  batch.set(doc(db, 'parcelMedia', signaturePhotoId), {
    id: signaturePhotoId,
    parcelId: parcel.id,
    kind: 'signature' as MediaKind,
    dataUrl: signatureDataUrl,
    ownerUid: user.uid,
    residentUid: parcel.residentUid,
    residentEmail: parcel.residentEmail,
    createdAt: serverTimestamp(),
  });

  if (handoverPhotoDataUrl && handoverPhotoId) {
    batch.set(doc(db, 'parcelMedia', handoverPhotoId), {
      id: handoverPhotoId,
      parcelId: parcel.id,
      kind: 'handover' as MediaKind,
      dataUrl: handoverPhotoDataUrl,
      ownerUid: user.uid,
      residentUid: parcel.residentUid,
      residentEmail: parcel.residentEmail,
      createdAt: serverTimestamp(),
    });
  }

  const cleanReceiver = receiverName.trim().slice(0, 120) || parcel.recipientName;

  batch.update(doc(db, 'parcels', parcel.id), {
    status: 'delivered',
    signaturePhotoId,
    deliveryPhotoId: handoverPhotoId || '',
    receivedByName: cleanReceiver,
    deliveredAt: serverTimestamp(),
    movementCount: parcel.movementCount + 1,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'parcels', parcel.id, 'movements', movementId), {
    id: movementId,
    parcelId: parcel.id,
    type: 'delivered',
    title: 'Encomenda entregue com assinatura digital',
    description: `Recebida e assinada na tela por ${cleanReceiver} (${parcel.unit}).`,
    actorUid: user.uid,
    actorName: actorName.trim().slice(0, 120) || cleanReceiver,
    actorRole,
    photoId: handoverPhotoId || '',
    signaturePhotoId,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', notificationId), {
    id: notificationId,
    parcelId: parcel.id,
    residentUid: parcel.residentUid,
    residentEmail: parcel.residentEmail,
    unit: parcel.unit,
    title: `Comprovante de entrega — ${parcel.platform}`,
    message: `Encomenda de ${parcel.senderName} entregue e assinada por ${cleanReceiver}.`,
    platform: parcel.platform,
    type: 'parcel_delivered',
    read: false,
    createdByUid: user.uid,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `parcels/${parcel.id}`);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveResident(input: {
  id?: string;
  name: string;
  unit: string;
  email: string;
  phone: string;
  linkedUid?: string;
}): Promise<void> {
  const residentId = input.id || generateId('res');
  const path = `residents/${residentId}`;
  const cleanEmail = input.email.trim().toLowerCase().slice(0, 120);
  try {
    if (input.id) {
      await updateDoc(doc(db, 'residents', residentId), {
        name: input.name.trim().slice(0, 120),
        unit: input.unit.trim().slice(0, 40),
        email: cleanEmail,
        phone: input.phone.trim().slice(0, 30),
        linkedUid: (input.linkedUid || '').trim().slice(0, 128),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'residents', residentId), {
        id: residentId,
        name: input.name.trim().slice(0, 120),
        unit: input.unit.trim().slice(0, 40),
        email: cleanEmail,
        phone: input.phone.trim().slice(0, 30),
        linkedUid: (input.linkedUid || '').trim().slice(0, 128),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteResident(residentId: string): Promise<void> {
  const path = `residents/${residentId}`;
  try {
    await deleteDoc(doc(db, 'residents', residentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface WhatsAppDispatchResult {
  mode: 'cloud_api' | 'wa_link';
  normalizedPhone: string;
  waUrl: string;
  messageId?: string;
  apiFallbackReason?: string;
}

export async function sendParcelWhatsAppMessage(params: {
  parcel: Parcel;
  phone: string;
  message: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<WhatsAppDispatchResult> {
  const user = auth.currentUser;
  if (!user) throw new Error('Usuário não autenticado.');

  const idToken = await user.getIdToken();
  const res = await fetch('/api/whatsapp/send', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      phone: params.phone,
      message: params.message,
    }),
  });

  const payload = (await res.json()) as WhatsAppDispatchResult & { error?: string };
  if (!res.ok) {
    throw new Error(payload.error || 'Falha ao enviar mensagem pelo WhatsApp.');
  }

  const movementId = generateId('mov');
  const cleanPhone = params.phone.trim().slice(0, 30);
  const cleanActor = params.actorName.trim().slice(0, 120) || 'Porteiro';
  const batch = writeBatch(db);

  if (params.parcel.status !== 'delivered') {
    batch.update(doc(db, 'parcels', params.parcel.id), {
      residentPhone: cleanPhone,
      movementCount: params.parcel.movementCount + 1,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'parcels', params.parcel.id, 'movements', movementId), {
    id: movementId,
    parcelId: params.parcel.id,
    type: 'whatsapp_sent',
    title:
      payload.mode === 'cloud_api'
        ? 'Mensagem enviada automaticamente no WhatsApp'
        : 'Mensagem preparada para WhatsApp do morador',
    description: `Destinatário: ${params.parcel.recipientName} (${cleanPhone}).`,
    actorUid: user.uid,
    actorName: cleanActor,
    actorRole: params.actorRole,
    photoId: '',
    signaturePhotoId: '',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `parcels/${params.parcel.id}/movements/${movementId}`);
  }

  return payload;
}

