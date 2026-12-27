import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ApiError } from './apiClient';
import { logout as backendLogout } from './sellerApi';
import { useAppStore } from './store';

/** Revoke the server session before dropping credentials and account caches. */
export function useSignOut() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const logout = useAppStore((state) => state.logout);
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const signOut = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError('');
    try {
      await backendLogout();
    } catch (caught) {
      // A rejected token is already expired. Other failures leave a retryable session.
      if (!(caught instanceof ApiError && caught.status === 401)) {
        setError(caught instanceof Error ? caught.message : String(caught));
        inFlight.current = false;
        setPending(false);
        return;
      }
    }
    logout();
    await client.cancelQueries();
    client.clear();
    navigate('/login', { replace: true });
  };
  return { signOut, pending, error };
}
