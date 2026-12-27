import { useCallback, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Bold, Check, CircleAlert, ImagePlus, List, LoaderCircle, Plus, Save, Trash2 } from 'lucide-react';
import { Button, ConfirmDialog, EmptyState, PageHeader } from '../../components/ui';
import { WorkspaceLink } from '../../components/WorkspaceLink';
import { useWorkspace } from '../../lib/workspace';
import { ApiError } from '../../lib/apiClient';
import { money, stockApi, type StockProduct } from '../../lib/stockApi';
import '../../styles/stock.css';

type Row = { key: string; id: number | null; name: string; reference: string; quantity: string; price: string; image: File | null; preview: string };

const rowsFrom = (product: StockProduct): Row[] => (product.variants || []).map((variant) => ({
  key: `variant-${variant.id}`, id: variant.id, name: variant.name, reference: variant.reference,
  quantity: String(variant.quantity), price: variant.price === null ? '' : String(variant.price), image: null, preview: '',
}));

export function StockProductEdit() {
  const { t } = useTranslation();
  const label$ = useCallback((key: string, fallback: string) => t(`seller.stock.${key}`, { defaultValue: fallback }), [t]);
  const { storeId = '' } = useWorkspace();
  const { productId = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['stock-product', storeId, productId], queryFn: () => stockApi.get(storeId, productId), enabled: Boolean(storeId && productId) });

  const [loaded, setLoaded] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [buyingPrice, setBuyingPrice] = useState('');
  const [quantity, setQuantity] = useState('');
  const [active, setActive] = useState(true);
  const [image, setImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  // Checked from the declinations the product really holds, never from `is_variant`
  // alone: a legacy single-declination product must not lose its row on a save.
  const [hasVariants, setHasVariants] = useState(false);
  const [confirmDropVariants, setConfirmDropVariants] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  const product = query.data?.data;
  if (product && loaded !== `${product.id}`) {
    setLoaded(`${product.id}`);
    setName(product.name);
    setDescription(product.description);
    setSellingPrice(product.selling_price === null ? '' : String(product.selling_price));
    setBuyingPrice(product.buying_price === null ? '' : String(product.buying_price));
    setQuantity(String(product.quantity));
    setActive(product.active);
    setRows(rowsFrom(product));
    setHasVariants((product.variants || []).length > 0);
  }

  const toggleVariants = (next: boolean) => {
    if (!next && rows.length > 0) { setConfirmDropVariants(true); return; }
    setHasVariants(next);
  };

  const setRow = (key: string, patch: Partial<Row>) => setRows((current) => current.map((row) => {
    if (row.key !== key) return row;
    if (patch.image !== undefined) {
      if (row.preview) URL.revokeObjectURL(row.preview);
      patch = { ...patch, preview: patch.image ? URL.createObjectURL(patch.image) : '' };
    }
    return { ...row, ...patch };
  }));
  const distributed = rows.reduce((total, row) => total + (Number(row.quantity) || 0), 0);
  const totalQuantity = quantity.trim() === '' ? null : Number(quantity);
  const mismatch = hasVariants && totalQuantity !== null && distributed !== totalQuantity;
  const wrap = (open: string, close: string) => setDescription((current) => `${current}${open}${close}`);

  async function save() {
    if (busy || !product) return;
    setBusy(true); setError(''); setFieldErrors({});
    try {
      const payload = new FormData();
      payload.append('_method', 'PUT');
      payload.append('name', name.trim());
      if (description.trim()) payload.append('description', description.trim());
      payload.append('selling_price', sellingPrice);
      if (buyingPrice.trim()) payload.append('buying_price', buyingPrice);
      if (quantity.trim()) payload.append('quantity', quantity);
      payload.append('active', active ? '1' : '0');
      payload.append('is_variant', hasVariants ? '1' : '0');
      if (image) payload.append('image', image);
      if (hasVariants) rows.forEach((row, index) => {
        if (row.id) payload.append(`variants[${index}][id]`, String(row.id));
        payload.append(`variants[${index}][name]`, row.name.trim() || name.trim());
        payload.append(`variants[${index}][reference]`, row.reference.trim());
        payload.append(`variants[${index}][quantity]`, String(Number(row.quantity) || 0));
        if (row.price.trim()) payload.append(`variants[${index}][price]`, row.price);
        if (row.image) payload.append(`variants[${index}][image]`, row.image);
      });
      const saved = await stockApi.update(storeId, productId, payload);
      queryClient.setQueryData(['stock-product', storeId, productId], saved);
      await queryClient.invalidateQueries({ queryKey: ['stock-products', storeId] });
      navigate(`/app/store/${storeId}/stock/${productId}`);
    } catch (caught) {
      if (caught instanceof ApiError) { setFieldErrors(caught.errors); setError(Object.values(caught.errors)[0]?.[0] || caught.message); }
      else setError(caught instanceof Error ? caught.message : 'Enregistrement impossible.');
      setBusy(false);
    }
  }

  async function remove() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      await stockApi.remove(storeId, productId);
      await queryClient.invalidateQueries({ queryKey: ['stock-products', storeId] });
      navigate(`/app/store/${storeId}/stock`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Suppression impossible.');
      setConfirmDelete(false); setBusy(false);
    }
  }

  if (query.isPending) return <div className="card accounting-loading"><LoaderCircle className="spin" /> Chargement du produit…</div>;
  if (!product) return <div className="card"><EmptyState title="Produit introuvable" text={query.error instanceof Error ? query.error.message : 'Ce produit n’appartient pas à cette boutique.'} action={<WorkspaceLink className="button primary" to="/app/stock">Retour au stock</WorkspaceLink>} /></div>;

  const canSave = name.trim().length > 0 && sellingPrice.trim() !== '' && Number(sellingPrice) >= 0 && !mismatch
    && (hasVariants
      ? rows.length > 0 && rows.every((row) => row.reference.trim().length > 0)
      : quantity.trim() !== '' && Number(quantity) >= 0);

  return <div className="stock-page">
    <div className="stock-head">
      <PageHeader eyebrow="CATALOGUE" title={`Modifier ${product.name}`} description="Ajustez les informations globales, les déclinaisons et leurs quantités." />
      <WorkspaceLink className="button secondary" to={`/app/stock/${product.id}`}><ArrowLeft size={17} /> Retour au produit</WorkspaceLink>
    </div>

    <div className="stock-wizard-layout">
      <section className="card stock-wizard-main">
        <h2>Informations globales</h2>
        <p>Ces informations sont partagées par toutes les déclinaisons. Les prix spécifiques restent prioritaires.</p>
        <div className="stock-fields">
          <label><span>Titre du produit *</span><input required maxLength={255} value={name} onChange={(event) => setName(event.target.value)} /></label>
          <div>
            <div className="stock-editor-head">
              <label htmlFor="stock-description">Description enrichie</label>
              <div className="stock-editor-tools">
                <Button variant="secondary" onClick={() => wrap('<strong>', '</strong>')}><Bold size={16} /> Gras</Button>
                <Button variant="secondary" onClick={() => wrap('<ul><li>', '</li></ul>')}><List size={16} /> Liste</Button>
              </div>
            </div>
            <textarea id="stock-description" maxLength={5000} value={description} onChange={(event) => setDescription(event.target.value)} />
            <p className="stock-counter">{description.length}/5000</p>
          </div>
          <div className="stock-two">
            <label><span>Prix de base *</span><span className="stock-suffix"><input required type="number" min={0} step="0.01" value={sellingPrice} onChange={(event) => setSellingPrice(event.target.value)} /><span>MAD</span></span></label>
            <label><span>Prix d’achat (facultatif)</span><span className="stock-suffix"><input type="number" min={0} step="0.01" value={buyingPrice} onChange={(event) => setBuyingPrice(event.target.value)} /><span>MAD</span></span></label>
          </div>
          <label>
            <span>{hasVariants ? 'Quantité totale' : label$('totalQuantityRequired', 'Quantité totale *')}</span>
            <input type="number" min={0} step={1} required={!hasVariants} value={quantity} onChange={(event) => setQuantity(event.target.value)} />
            {!hasVariants && <small className="stock-help">{label$('quantityHeldByProduct', 'Ce produit porte lui-même son stock : aucune déclinaison ne sera créée.')}</small>}
          </label>
          <div>
            <span className="stock-field-label">Image principale du produit</span>
            <label className="stock-drop">
              {imagePreview || product.image ? <img src={imagePreview || product.image || ''} alt="Aperçu de l’image principale" /> : <ImagePlus size={26} />}
              <strong>{image ? image.name : product.image ? 'Remplacer l’image principale' : 'Ajouter l’image principale'}</strong>
              <small>JPG, JPEG, PNG ou WebP · 5 Mo maximum · une seule image</small>
              <input hidden type="file" accept="image/jpeg,image/jpg,image/png,image/webp" onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                if (imagePreview) URL.revokeObjectURL(imagePreview);
                setImage(file); setImagePreview(file ? URL.createObjectURL(file) : '');
              }} />
            </label>
          </div>
          <div className="stock-two">
            <label className="stock-check">
              <input type="checkbox" checked={active} aria-describedby="stock-edit-active-hint" onChange={(event) => setActive(event.target.checked)} />
              <span><strong>Produit actif</strong><small id="stock-edit-active-hint">Un produit inactif reste en stock mais disparaît des sélecteurs de commande.</small></span>
            </label>
            <label className="stock-check">
              <input type="checkbox" checked={hasVariants} aria-describedby="stock-edit-variants-hint" onChange={(event) => toggleVariants(event.target.checked)} />
              <span>
                <strong>{label$('hasVariants', 'Ce produit possède des variantes')}</strong>
                <small id="stock-edit-variants-hint">{label$('hasVariantsHint', 'Activez cette option pour ajouter des variantes comme la taille, la couleur ou le modèle.')}</small>
              </span>
            </label>
          </div>
        </div>

        {hasVariants && <div className="stock-matrix editable" style={{ marginTop: 26 }}>
          <div className="stock-matrix-head">
            <div><strong>Déclinaisons</strong><p className="stock-counter">Une déclinaison déjà utilisée dans une commande ne peut pas être retirée.</p></div>
            <span className="stock-tag">Distribué : {distributed}{totalQuantity === null ? '' : ` / ${totalQuantity}`}</span>
          </div>
          <div className="stock-matrix-scroll">
            <table>
              <thead><tr><th>Déclinaison</th><th>Image</th><th>SKU</th><th>Quantité</th><th>Prix spécifique</th><th><span className="visually-hidden">Retirer</span></th></tr></thead>
              <tbody>{rows.map((row, index) => <tr key={row.key}>
                <td><input aria-label={`Nom de la déclinaison ${index + 1}`} maxLength={255} value={row.name} onChange={(event) => setRow(row.key, { name: event.target.value })} /></td>
                <td><label className="stock-row-image">{row.image ? <><img src={row.preview} alt="" />Changer</> : <><ImagePlus size={15} />Ajouter une image</>}
                  <input hidden type="file" accept="image/jpeg,image/jpg,image/png,image/webp" onChange={(event) => setRow(row.key, { image: event.target.files?.[0] ?? null })} /></label></td>
                <td><input aria-label={`SKU de la déclinaison ${index + 1}`} maxLength={255} value={row.reference} onChange={(event) => setRow(row.key, { reference: event.target.value })} />
                  {fieldErrors[`variants.${index}.reference`]?.[0] && <small role="alert">{fieldErrors[`variants.${index}.reference`][0]}</small>}</td>
                <td><input aria-label={`Quantité de la déclinaison ${index + 1}`} type="number" min={0} step={1} value={row.quantity} onChange={(event) => setRow(row.key, { quantity: event.target.value })} /></td>
                <td><span className="stock-suffix"><input aria-label={`Prix spécifique de la déclinaison ${index + 1}`} type="number" min={0} step="0.01" placeholder="Prix de base" value={row.price} onChange={(event) => setRow(row.key, { price: event.target.value })} /><span>MAD</span></span></td>
                <td><Button variant="secondary" disabled={rows.length === 1} onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}><Trash2 size={16} /><span className="visually-hidden">Retirer la déclinaison {index + 1}</span></Button></td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="stock-actions" style={{ marginTop: 16, paddingTop: 16 }}>
            <Button variant="secondary" onClick={() => setRows((current) => [...current, { key: `new-${Date.now()}`, id: null, name: '', reference: '', quantity: '0', price: '', image: null, preview: '' }])}><Plus size={16} /> Ajouter une déclinaison</Button>
          </div>
        </div>}

        {mismatch && <p className="stock-banner" role="status"><CircleAlert size={18} />La quantité distribuée ({distributed}) doit être égale à la quantité totale renseignée ({totalQuantity}).</p>}
        {error && <p className="stock-banner" role="alert"><CircleAlert size={18} />{error}</p>}

        <div className="stock-actions">
          <WorkspaceLink className="button secondary" to={`/app/stock/${product.id}`}>Annuler</WorkspaceLink>
          <Button disabled={busy || !canSave} onClick={() => void save()}>{busy ? <><LoaderCircle className="spin" size={17} /> Enregistrement…</> : <><Save size={17} /> Enregistrer les modifications</>}</Button>
        </div>
      </section>

      <aside className="card stock-summary">
        <h2>Résumé</h2>
        <dl>
          <dt>Référence</dt><dd>{rows[0]?.reference || product.code}</dd>
          <dt>Déclinaisons</dt><dd>{hasVariants ? rows.length : label$('noVariant', 'Sans variante')}</dd>
          <dt>Stock total</dt><dd>{hasVariants ? distributed : Number(quantity) || 0}</dd>
          <dt>Prix de base</dt><dd>{sellingPrice.trim() === '' ? 'À renseigner' : money(Number(sellingPrice))}</dd>
          <dt>État</dt><dd>{active ? 'Actif' : 'Inactif'}</dd>
        </dl>
        <div className="stock-note">
          <strong><Check size={17} /> Isolation du projet active</strong>
          <p>Les modifications ne touchent que le projet de votre session.</p>
        </div>
        <div className="connector-disconnect">
          {confirmDelete
            ? <><p>Supprimer définitivement {product.name} et ses déclinaisons ?</p><Button variant="secondary" disabled={busy} onClick={() => setConfirmDelete(false)}>Annuler</Button><Button variant="danger" disabled={busy} onClick={() => void remove()}>Confirmer la suppression</Button></>
            : <Button variant="secondary" onClick={() => setConfirmDelete(true)}><Trash2 size={16} /> Supprimer le produit</Button>}
        </div>
      </aside>
    </div>

    <ConfirmDialog
      open={confirmDropVariants}
      danger
      title={label$('convertTitle', 'Convertir en produit simple ?')}
      text={<p>{label$('convertText', 'Les {{count}} déclinaison(s) de ce produit seront supprimées à l’enregistrement. Une déclinaison déjà utilisée dans une commande bloquera la conversion.').replace('{{count}}', String(rows.length))}</p>}
      confirmLabel={label$('convertConfirm', 'Convertir en produit simple')}
      cancelLabel={label$('cancel', 'Annuler')}
      onConfirm={() => { setHasVariants(false); setConfirmDropVariants(false); }}
      onCancel={() => setConfirmDropVariants(false)}
    />
  </div>;
}
