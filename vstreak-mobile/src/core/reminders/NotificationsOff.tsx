import { PermissionOff } from '@/core/PermissionOff';
import type { PermissionState } from '@/core/usePermission';

/** Says that a reminder will not arrive, with the way to change that. */
export function NotificationsOff(props: PermissionState & { text: string }) {
  return <PermissionOff {...props} allowTitle="Allow notifications" />;
}
