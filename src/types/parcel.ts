import type { Timestamp } from 'firebase/firestore';

export type PlatformType =
  | 'Mercado Livre'
  | 'Shopee'
  | 'Amazon'
  | 'Shein'
  | 'Magalu'
  | 'AliExpress'
  | 'Correios'
  | 'Jadlog'
  | 'Loggi'
  | 'Outra';

export const PLATFORMS: PlatformType[] = [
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
];

export type ParcelStatus = 'waiting_pickup' | 'awaiting_signature' | 'delivered';
export type UserRole = 'resident' | 'doorman' | 'admin';
export type MovementType =
  | 'received'
  | 'notified'
  | 'whatsapp_sent'
  | 'awaiting_signature'
  | 'delivered';
export type MediaKind = 'label' | 'package' | 'handover' | 'signature';
export type NotificationType = 'parcel_arrived' | 'signature_requested' | 'parcel_delivered';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  unit: string;
  role: UserRole;
  phone: string;
  pushEnabled: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface StaffMember {
  uid: string;
  name: string;
  email: string;
  shift: string;
  active: boolean;
  createdAt: Timestamp | null;
}

export interface Resident {
  id: string;
  name: string;
  unit: string;
  email: string;
  phone: string;
  linkedUid: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Parcel {
  id: string;
  platform: PlatformType;
  senderName: string;
  recipientName: string;
  unit: string;
  trackingCode: string;
  notes: string;
  status: ParcelStatus;
  labelPhotoId: string;
  packagePhotoId: string;
  deliveryPhotoId: string;
  signaturePhotoId: string;
  residentUid: string;
  residentEmail: string;
  residentPhone?: string;
  registeredByUid: string;
  registeredByName: string;
  receivedByName: string;
  movementCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  deliveredAt?: Timestamp | null;
}

export interface ParcelMovement {
  id: string;
  parcelId: string;
  type: MovementType;
  title: string;
  description: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  photoId: string;
  signaturePhotoId: string;
  createdAt: Timestamp | null;
}

export interface ParcelMedia {
  id: string;
  parcelId: string;
  kind: MediaKind;
  dataUrl: string;
  ownerUid: string;
  residentUid: string;
  residentEmail: string;
  createdAt: Timestamp | null;
}

export interface AppNotification {
  id: string;
  parcelId: string;
  residentUid: string;
  residentEmail: string;
  unit: string;
  title: string;
  message: string;
  platform: string;
  type: NotificationType;
  read: boolean;
  createdByUid: string;
  createdAt: Timestamp | null;
}

export interface LabelExtractionResult {
  platform: PlatformType;
  senderName: string;
  recipientName: string;
  unit: string;
  trackingCode: string;
  confidence: 'high' | 'medium' | 'low';
  summary: string;
}
