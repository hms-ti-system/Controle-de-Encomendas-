# Security Specification — Portaria Express

## Data Invariants
1. **Identity Integrity**: A user creating `users/{userId}` can only assign `role: 'resident'` and `uid == request.auth.uid`. Only an existing Admin can create/modify `admins` or `staff` records.
2. **PII Isolation**: `users/{userId}` and `residents/{residentId}` contain `email` and `phone`. Non-staff users can only `get` or `list` their own record (`uid == request.auth.uid` / `linkedUid == request.auth.uid`).
3. **Parcel Integrity & Terminal State Locking**: Parcels are created by verified Staff/Admin with `status == 'waiting_pickup'`, server timestamp `createdAt == request.time`, and valid `labelPhotoId`. Once `status == 'delivered'`, non-admin updates are blocked forever.
4. **Action-Based Signature Confirmation**: A resident can only update a parcel they own (`residentUid == request.auth.uid` or verified `residentEmail`) to transition to `status: 'delivered'` while supplying `signaturePhotoId`, `receivedByName`, `deliveredAt == request.time`, and `updatedAt == request.time`.
5. **Immutable Audit Trail**: `parcels/{parcelId}/movements/{movementId}` enforces Master Gate `get()` on the parent parcel, validates `createdAt == request.time`, and forbids all updates and deletes.
6. **Media Isolation**: `parcelMedia/{mediaId}` validates `dataUrl` prefix `data:image/`, caps size at 350KB, and forbids updates.

## Dirty Dozen Adversarial Payloads
1. Self-escalation: User creates `users/{uid}` with `role: 'admin'`. -> DENIED
2. Ghost field injection: User creates `parcels/{id}` with extra `isPaid: true` field. -> DENIED
3. Timestamp spoofing: Staff creates `parcels/{id}` with backdated `createdAt`. -> DENIED
4. Unverified email spoof: User with `email_verified: false` attempts write. -> DENIED
5. ID poisoning: Request uses 300-char document ID `{parcelId}`. -> DENIED
6. Status shortcutting: Resident attempts to mark another resident's parcel `delivered`. -> DENIED
7. Post-delivery tampering: Resident or doorman attempts to edit `signaturePhotoId` after `status == 'delivered'`. -> DENIED
8. Movement tampering: User attempts `update` or `delete` on `parcels/{id}/movements/{mId}`. -> DENIED
9. Orphaned movement: User creates `movements/{mId}` referencing non-existent parcel. -> DENIED
10. Oversized media DoW: User writes `parcelMedia/{id}` with >350KB payload. -> DENIED
11. PII scraping: Resident executes `list` on `residents` without matching `linkedUid`. -> DENIED
12. Notification hijacking: Resident updates `message` or `residentUid` on `notifications/{id}` instead of only `read`. -> DENIED
