import { useState } from 'react';
import { Toast } from '../../components/ui';
import { useAppStore } from '../../lib/store';

/** Toast + admin flag shared by every settings page. */
export function useSettingsPage() {
  const role = useAppStore((s) => s.role);
  const canEdit = role === 'owner' || role === 'admin';
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' }>({ message: '', tone: 'success' });
  const notify = (message: string, tone: 'success' | 'error' = 'success') => setToast({ message, tone });
  const toastNode = <Toast message={toast.message} tone={toast.tone} onClose={() => setToast((s) => ({ ...s, message: '' }))} />;
  return { canEdit, notify, toastNode };
}
