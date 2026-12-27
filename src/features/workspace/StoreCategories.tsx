import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { workspaceApi } from '../../lib/workspaceApi';

export function StoreCategories({ stores }: { stores: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  return <section className="card"><button className="button secondary" aria-expanded={open} onClick={() => setOpen(!open)}>Gérer les catégories</button>{open && <CategoryForms stores={stores} />}</section>;
}
function CategoryForms({ stores }: { stores: { id: string; name: string }[] }) {
  const query = useQuery({ queryKey: ['store-category-options'], queryFn: workspaceApi.projectOptions });
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [success, setSuccess] = useState('');
  const save = async (event: FormEvent<HTMLFormElement>, create: boolean) => {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); setBusy(true); setError(''); setSuccess('');
    try {
      if (create) { await workspaceApi.addCategory(String(data.get('name'))); form.reset(); await query.refetch(); }
      else await workspaceApi.assignCategory(String(data.get('store')), data.get('category') ? Number(data.get('category')) : null);
      setSuccess(create ? 'Catégorie ajoutée.' : 'Catégorie de la boutique enregistrée.');
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Enregistrement impossible.'); } finally { setBusy(false); }
  };
  return <div><p>Créez vos catégories quand vous en avez besoin, puis affectez-les à vos boutiques.</p>{query.isPending ? <p>Chargement…</p> : query.error ? <p role="alert">{query.error.message}<button onClick={() => void query.refetch()}>Réessayer</button></p> : <><form onSubmit={(e) => void save(e, true)}><fieldset disabled={busy} className="extension-fields"><legend>Ajouter une catégorie</legend><label className="field">Nom de la catégorie<input name="name" required maxLength={100} /></label><button className="button primary">Ajouter la catégorie</button></fieldset></form><form onSubmit={(e) => void save(e, false)}><fieldset disabled={busy} className="extension-fields"><legend>Affecter une catégorie</legend><label className="field">Boutique<select name="store" required>{stores.filter((s) => /^\d+$/.test(s.id)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label className="field">Catégorie<select name="category"><option value="">Sans catégorie</option>{query.data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><button className="button secondary">Enregistrer la catégorie</button></fieldset></form></>}{error && <p role="alert">{error}</p>}{success && <p role="status">{success}</p>}</div>;
}
