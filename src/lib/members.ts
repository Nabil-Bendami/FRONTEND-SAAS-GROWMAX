import { useEffect, useState } from 'react';
import { ApiError } from './apiClient';
import { deleteMember, fetchOperators, fetchUsers, type Operator, type SellerUser } from './sellerApi';
import { useAppStore } from './store';

export const memberRoles = {
  admin: { label: 'Administrateur', description: 'Coordination des boutiques et des opérations.' },
  confirmation: {
    label: 'Confirmation',
    description: 'Appels clients et confirmation des commandes.',
  },
  tracking: { label: 'Suivi', description: 'Suivi des expéditions et des retours.' },
  finance: { label: 'Finance', description: 'Suivi financier et rapprochements.' },
  driver: { label: 'Livreur', description: 'Livraison des commandes affectées.' },
};
export type MemberRole = keyof typeof memberRoles;
export type OperatorAccessRole = MemberRole | 'cashier' | 'responder';
export interface Member {
  id: string;
  name: string;
  firstName?: string;
  lastName?: string;
  email: string;
  phone: string;
  username?: string;
  profileImage?: string;
  role: MemberRole;
  roles?: OperatorAccessRole[];
  isAdmin?: boolean;
  isManager?: boolean;
  visibleStatuses?: string[];
  handledStatuses?: string[];
  credentialConfigured?: boolean;
  storeIds: string[];
  status: 'active' | 'suspended';
  createdAt: string;
  updatedAt: string;
}
export type MemberInput = Pick<Member, 'name' | 'email' | 'phone' | 'role' | 'storeIds'> &
  Partial<
    Pick<
      Member,
      | 'firstName'
      | 'lastName'
      | 'username'
      | 'profileImage'
      | 'roles'
      | 'isAdmin'
      | 'isManager'
      | 'visibleStatuses'
      | 'handledStatuses'
      | 'credentialConfigured'
      | 'status'
    >
  >;
/** Maps a `users` row from GET /api/v1/users onto the shape the members UI renders. */
export function toMember(user: SellerUser): Member {
  return {
    id: String(user.id),
    name: `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || user.email,
    firstName: user.first_name,
    lastName: user.last_name,
    email: user.email,
    phone: user.phone || '',
    username: user.username,
    role: (user.is_admin === 'Administrator' ? 'admin' : user.access_roles?.includes('tracking') ? 'tracking' : user.access_roles?.includes('cashier') ? 'finance' : 'confirmation') as MemberRole,
    roles: user.access_roles?.length ? user.access_roles : ['confirmation'],
    isAdmin: user.is_admin === 'Administrator',
    isManager: user.is_manager,
    visibleStatuses: user.visible_statuses,
    handledStatuses: user.handled_statuses,
    storeIds: (user.store_ids || []).map(String),
    status: user.status === 'enabled' ? 'active' : 'suspended',
    createdAt: user.created_at || '',
    updatedAt: user.updated_at || '',
  };
}

export function useOwnerMembers() {
  return useBackendMembers().members;
}

/**
 * Members loaded from Laravel (GET /api/v1/users), mapped onto the local
 * `Member` shape the members UI already renders.
 *
 * Member records and mutations are persisted through the Seller API.
 */
export function useBackendMembers() {
  const authenticated = useAppStore((state) => state.authenticated);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let active = true;
    const load = () => {
      if (!authenticated) {
        setMembers([]);
        return;
      }
      setLoading(true);
      setError(null);

      fetchUsers()
        .then((users) => {
          if (!active) return;
          setMembers(users.map(toMember));
        })
        .catch((caught) => {
          if (!active) return;
          setError(caught instanceof ApiError ? caught : new ApiError('Chargement impossible.', 0, 'unknown'));
          setMembers([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    void load();

    return () => {
      active = false;
    };
  }, [authenticated, reloadToken]);

  const remove = async (id: string) => {
    const result = await deleteMember(id);
    if (!result.success) throw new Error(result.message || 'Suppression impossible.');
    setMembers((current) => current.filter((member) => member.id !== id));
    setReloadToken((value) => value + 1);
  };

  return { members, loading, error, remove, retry: () => setReloadToken((value) => value + 1) };
}

/** Operators (GET /api/v1/getOperators) for assignment dropdowns. */
export function useOperators() {
  const authenticated = useAppStore((state) => state.authenticated);
  const [operators, setOperators] = useState<Operator[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const load = () => {
      if (!authenticated) {
        setOperators([]);
        return;
      }
      setLoading(true);
      fetchOperators()
        .then((rows) => {
          if (active) setOperators(rows);
        })
        .catch(() => {
          if (active) setOperators([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    void load();
    return () => {
      active = false;
    };
  }, [authenticated]);

  return { operators, loading };
}
