import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Bold, Boxes, Check, CircleAlert, Coins, FileText, ImagePlus, List, LoaderCircle, Package, Plus, Save, Shirt, Sparkles, Laptop, Footprints } from 'lucide-react';
import { Button, ConfirmDialog, EmptyState, PageHeader } from '../../components/ui';
import { WorkspaceLink } from '../../components/WorkspaceLink';
import { useWorkspace } from '../../lib/workspace';
import { ApiError } from '../../lib/apiClient';
import { money, referenceFor, stockApi, type StockType } from '../../lib/stockApi';
import '../../styles/stock.css';

const typeIcons: Record<string, typeof Shirt> = { vetements: Shirt, chaussures: Footprints, electronique: Laptop, beaute: Sparkles, generique: Package };

type Attribute = { name: string; values: string[]; enabled: string[] };
type Row = { reference: string; quantity: string; price: string; image: File | null; preview: string };
type Combination = { key: string; parts: { attribute: string; value: string }[] };

function combinations(attributes: Attribute[]): Combination[] {
  const groups = attributes.filter((attribute) => attribute.enabled.length > 0);
  if (groups.length === 0) return [{ key: 'simple', parts: [] }];
  return groups.reduce<Combination[]>((rows, group) => rows.flatMap((row) => group.enabled.map((value) => ({
    key: [...row.parts, { attribute: group.name, value }].map((part) => `${part.attribute}:${part.value}`).join('|'),
    parts: [...row.parts, { attribute: group.name, value }],
  }))), [{ key: '', parts: [] }]);
}

const label = (combination: Combination) => combination.parts.map((part) => `${part.attribute}: ${part.value}`).join(' / ');

export function StockProductWizard() {
  const { t } = useTranslation();
  const label$ = useCallback((key: string, fallback: string) => t(`seller.stock.${key}`, { defaultValue: fallback }), [t]);
  const { storeId = '' } = useWorkspace();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const catalog = useQuery({ queryKey: ['stock-products', storeId], queryFn: () => stockApi.list(storeId), enabled: Boolean(storeId) });

  const [step, setStep] = useState(1);
  const [type, setType] = useState<StockType | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [buyingPrice, setBuyingPrice] = useState('');
  const [quantity, setQuantity] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const [active, setActive] = useState(true);
  // Opt-in: a product is simple until the seller says it carries declinations.
  const [hasVariants, setHasVariants] = useState(false);
  const [confirmDropVariants, setConfirmDropVariants] = useState(false);
  const [code, setCode] = useState('');
  const [attributes, setAttributes] = useState<Attribute[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const combos = useMemo(() => combinations(attributes), [attributes]);
  const rowFor = (combination: Combination): Row => rows[combination.key]
    || { reference: referenceFor(type?.prefix || 'REF', combination.parts.map((part) => part.value)), quantity: '0', price: '', image: null, preview: '' };
  const setRow = (combination: Combination, patch: Partial<Row>) => {
    const current = rowFor(combination);
    if (patch.image !== undefined) {
      if (current.preview) URL.revokeObjectURL(current.preview);
      patch = { ...patch, preview: patch.image ? URL.createObjectURL(patch.image) : '' };
    }
    setRows((rowsState) => ({ ...rowsState, [combination.key]: { ...current, ...patch } }));
  };
  const distributed = combos.reduce((total, combination) => total + (Number(rowFor(combination).quantity) || 0), 0);
  const totalQuantity = quantity.trim() === '' ? null : Number(quantity);
  const mismatch = totalQuantity !== null && distributed !== totalQuantity;
  const [imagePreview, setImagePreview] = useState('');

  const chooseType = (chosen: StockType) => {
    setType(chosen);
    setAttributes(chosen.attributes.map((attribute) => ({ name: attribute.name, values: attribute.values, enabled: [...attribute.values] })));
    Object.values(rows).forEach((row) => { if (row.preview) URL.revokeObjectURL(row.preview); });
    setRows({});
    setStep(2);
  };
  const clearVariants = () => {
    Object.values(rows).forEach((row) => { if (row.preview) URL.revokeObjectURL(row.preview); });
    setRows({});
    setFieldErrors({});
    setStep((current) => Math.min(current, 2));
  };
  /** Dropping a configured matrix is destructive, so it is confirmed first. */
  const toggleVariants = (next: boolean) => {
    if (!next && Object.keys(rows).length > 0) { setConfirmDropVariants(true); return; }
    setHasVariants(next);
    if (!next) clearVariants();
  };
  const toggleValue = (attributeName: string, value: string) => setAttributes((current) => current.map((attribute) => attribute.name !== attributeName ? attribute
    : { ...attribute, enabled: attribute.enabled.includes(value) ? attribute.enabled.filter((item) => item !== value) : [...attribute.enabled, value] }));
  const addValue = (attributeName: string) => {
    const value = (drafts[attributeName] || '').trim();
    if (!value) return;
    setAttributes((current) => current.map((attribute) => attribute.name !== attributeName || attribute.values.includes(value) ? attribute
      : { ...attribute, values: [...attribute.values, value], enabled: [...attribute.enabled, value] }));
    setDrafts((current) => ({ ...current, [attributeName]: '' }));
  };
  const wrap = (open: string, close: string) => setDescription((current) => `${current}${open}${close}`);

  async function submit() {
    if (!type || busy) return;
    setBusy(true); setError(''); setFieldErrors({});
    try {
      const payload = new FormData();
      payload.append('type', type.key);
      payload.append('name', name.trim());
      if (description.trim()) payload.append('description', description.trim());
      payload.append('selling_price', sellingPrice);
      if (buyingPrice.trim()) payload.append('buying_price', buyingPrice);
      if (quantity.trim() || !hasVariants) payload.append('quantity', quantity.trim() || '0');
      payload.append('active', active ? '1' : '0');
      // `products.is_variant` is the column that tells the two shapes apart.
      payload.append('is_variant', hasVariants ? '1' : '0');
      if (image) payload.append('image', image);
      if (hasVariants) {
        combos.forEach((combination, index) => {
          const row = rowFor(combination);
          payload.append(`variants[${index}][name]`, label(combination) || name.trim() || 'Déclinaison unique');
          payload.append(`variants[${index}][reference]`, row.reference.trim());
          payload.append(`variants[${index}][quantity]`, String(Number(row.quantity) || 0));
          if (row.price.trim()) payload.append(`variants[${index}][price]`, row.price);
          if (row.image) payload.append(`variants[${index}][image]`, row.image);
        });
      } else if (code.trim()) {
        // No `variants` key at all: the server writes no declination row.
        payload.append('code', code.trim());
      }
      const created = await stockApi.create(storeId, payload);
      await queryClient.invalidateQueries({ queryKey: ['stock-products', storeId] });
      if (hasVariants) navigate(`/app/store/${storeId}/stock/${created.data.id}`);
      else navigate(`/app/store/${storeId}/stock`, { state: { notice: label$('productCreated', 'Produit créé.') } });
    } catch (caught) {
      if (caught instanceof ApiError) { setFieldErrors(caught.errors); setError(Object.values(caught.errors)[0]?.[0] || caught.message); }
      else setError(caught instanceof Error ? caught.message : 'Création impossible.');
      setBusy(false);
    }
  }

  if (catalog.isPending) return <div className="card accounting-loading"><LoaderCircle className="spin" /> Chargement du catalogue…</div>;
  if (!catalog.data) return <div className="card"><EmptyState title="Création indisponible" text={catalog.error instanceof Error ? catalog.error.message : 'Activez la gestion de stock pour cette boutique.'} action={<WorkspaceLink className="button primary" to="/app/stock">Retour au stock</WorkspaceLink>} /></div>;
  if (!catalog.data.can_manage) return <div className="card"><EmptyState title="Action réservée" text="Seul un administrateur peut créer un produit dans cette boutique." action={<WorkspaceLink className="button primary" to="/app/stock">Retour au stock</WorkspaceLink>} /></div>;

  const steps = [['Type de produit', 'Catégorie et modèle d’attributs'], ['Informations', 'Contenu, prix et médias'],
    ...(hasVariants ? [['Variantes', 'Combinaisons, SKU et stock']] : [])];
  const lastStep = steps.length;
  const infoReady = Boolean(name.trim()) && sellingPrice.trim() !== '' && Number(sellingPrice) >= 0
    && (hasVariants || (quantity.trim() !== '' && Number(quantity) >= 0));
  const canContinue = step === 1 ? Boolean(type) : step === 2 ? infoReady : false;
  const canCreate = hasVariants
    ? combos.every((combination) => rowFor(combination).reference.trim().length > 0) && !mismatch
    : infoReady;

  return <div className="stock-page">
    <div className="stock-head">
      <PageHeader eyebrow="CATALOGUE" title="Nouveau produit" description="Configurez le produit, générez ses déclinaisons puis publiez l’ensemble dans le projet actif." />
      <WorkspaceLink className="button secondary" to="/app/stock"><ArrowLeft size={17} /> Retour au stock</WorkspaceLink>
    </div>

    <nav className="stock-steps" aria-label="Étapes de création">
      {steps.map(([title, hint], index) => <div key={title} className={`stock-step ${step === index + 1 ? 'current' : step > index + 1 ? 'done' : ''}`} aria-current={step === index + 1 ? 'step' : undefined}>
        <i>{step > index + 1 ? <Check size={18} /> : index + 1}</i>
        <span><strong>{title}</strong><small>{hint}</small></span>
      </div>)}
    </nav>

    <div className="stock-wizard-layout">
      <section className="card stock-wizard-main">
        <p className="stock-stage">Étape {step} sur {lastStep}</p>

        {step === 1 && <>
          <h2>Quel type de produit créez-vous ?</h2>
          <p>Ce choix prépare automatiquement les attributs les plus utiles. Vous pourrez les adapter à l’étape suivante.</p>
          <div className="stock-types">{catalog.data.types.map((item) => {
            const Icon = typeIcons[item.key] || Package;
            return <button key={item.key} type="button" className="stock-type" aria-pressed={type?.key === item.key} onClick={() => chooseType(item)}>
              <i><Icon size={22} /></i><strong>{item.label}</strong><small>{item.hint}</small>
            </button>;
          })}</div>
        </>}

        {step === 2 && <>
          <h2>Finalisez les informations globales</h2>
          <p>Ces informations sont partagées par toutes les variantes. Les prix spécifiques restent prioritaires.</p>
          <div className="stock-fields">
            <section className="stock-group" aria-labelledby="stock-group-info"><h3 id="stock-group-info"><FileText size={17} /> Informations générales</h3>
              <label><span>Titre du produit *</span><input required maxLength={255} placeholder="Ex. T-shirt essentiel en coton" value={name} onChange={(event) => setName(event.target.value)} /></label>
              <div>
                <div className="stock-editor-head">
                  <label htmlFor="stock-description">Description enrichie</label>
                  <div className="stock-editor-tools">
                    <Button variant="secondary" onClick={() => wrap('<strong>', '</strong>')}><Bold size={16} /> Gras</Button>
                    <Button variant="secondary" onClick={() => wrap('<ul><li>', '</li></ul>')}><List size={16} /> Liste</Button>
                  </div>
                </div>
                <textarea id="stock-description" maxLength={5000} placeholder="Décrivez les matières, bénéfices, conseils d’utilisation…" value={description} onChange={(event) => setDescription(event.target.value)} />
                <p className="stock-counter">{description.length}/5000</p>
              </div>
            </section>
            <section className="stock-group" aria-labelledby="stock-group-price"><h3 id="stock-group-price"><Coins size={17} /> Prix</h3>
              <div className="stock-two">
                <label><span>Prix de base *</span><span className="stock-suffix"><input required type="number" min={0} step="0.01" placeholder="0,00" value={sellingPrice} onChange={(event) => setSellingPrice(event.target.value)} /><span>MAD</span></span></label>
                <label><span>Prix d’achat (facultatif)</span><span className="stock-suffix"><input type="number" min={0} step="0.01" placeholder="0,00" value={buyingPrice} onChange={(event) => setBuyingPrice(event.target.value)} /><span>MAD</span></span></label>
              </div>
            </section>
            <section className="stock-group" aria-labelledby="stock-group-media"><h3 id="stock-group-media"><ImagePlus size={17} /> Média</h3>
              <div>
                <span className="stock-field-label">Image principale du produit</span>
                <label className="stock-drop">
                  {imagePreview ? <img src={imagePreview} alt="Aperçu de l’image principale" /> : <ImagePlus size={26} />}
                  <strong>{image ? image.name : 'Ajouter l’image principale'}</strong>
                  <small>JPG, JPEG, PNG ou WebP · 5 Mo maximum · une seule image</small>
                  <input hidden type="file" accept="image/jpeg,image/jpg,image/png,image/webp" onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    if (imagePreview) URL.revokeObjectURL(imagePreview);
                    setImage(file); setImagePreview(file ? URL.createObjectURL(file) : '');
                  }} />
                </label>
              </div>
            </section>
            <section className="stock-group" aria-labelledby="stock-group-stock"><h3 id="stock-group-stock"><Boxes size={17} /> Stock</h3>
              <div className="stock-two">
                <div className="stock-stack">
                  <label>
                    <span>{hasVariants ? label$('totalQuantityOptional', 'Quantité totale (facultatif)') : label$('totalQuantityRequired', 'Quantité totale *')}</span>
                    <input type="number" min={0} step={1} required={!hasVariants} placeholder="Ex. 100" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
                    <small className="stock-help">{hasVariants
                      ? label$('quantityFromMatrix', 'Laissez vide pour laisser la matrice des variantes fixer le stock.')
                      : label$('quantityHeldByProduct', 'Ce produit porte lui-même son stock : aucune déclinaison ne sera créée.')}</small>
                  </label>
                  {!hasVariants && <label>
                    <span>{label$('referenceOptional', 'Référence / SKU (facultatif)')}</span>
                    <input maxLength={255} placeholder="Ex. GEN-TSHIRT" value={code} onChange={(event) => setCode(event.target.value)} />
                    <small className="stock-help">{label$('referenceGenerated', 'Laissez vide pour générer automatiquement une référence unique.')}</small>
                  </label>}
                </div>
                <div className="stock-stack">
                  <label className="stock-check">
                    <input type="checkbox" checked={active} aria-describedby="stock-active-hint" onChange={(event) => setActive(event.target.checked)} />
                    <span><strong>Produit actif dès sa création</strong><small id="stock-active-hint">Il sera immédiatement disponible dans le stock et les sélecteurs de commande.</small></span>
                  </label>
                  <label className="stock-check">
                    <input type="checkbox" checked={hasVariants} aria-describedby="stock-variants-hint" onChange={(event) => toggleVariants(event.target.checked)} />
                    <span>
                      <strong>{label$('hasVariants', 'Ce produit possède des variantes')}</strong>
                      <small id="stock-variants-hint">{label$('hasVariantsHint', 'Activez cette option pour ajouter des variantes comme la taille, la couleur ou le modèle.')}</small>
                    </span>
                  </label>
                </div>
              </div>
            </section>
          </div>
        </>}

        {step === 3 && hasVariants && <>
          <div className="stock-matrix-head">
            <div>
              <h2>Construisez vos variantes</h2>
              <p>Activez les valeurs voulues. La matrice est recalculée automatiquement sans perdre vos saisies.</p>
            </div>
            <div className="stock-tags">
              <span className="stock-tag">Distribué : {distributed}{totalQuantity === null ? '' : ` / ${totalQuantity}`}</span>
              <span className="stock-tag accent">{combos.length} variante{combos.length > 1 ? 's' : ''}</span>
            </div>
          </div>
          {attributes.length > 0 && <div className="stock-attributes">{attributes.map((attribute) => <div className="stock-attribute" key={attribute.name}>
            <strong>{attribute.name}</strong>
            <div className="stock-values">{attribute.values.map((value) => <button key={value} type="button" className="stock-chip" aria-pressed={attribute.enabled.includes(value)} onClick={() => toggleValue(attribute.name, value)}>{value}</button>)}</div>
            <div className="stock-add">
              <input aria-label={`Ajouter ${attribute.name}`} placeholder={`Ajouter ${attribute.name}…`} maxLength={60} value={drafts[attribute.name] || ''}
                onChange={(event) => setDrafts({ ...drafts, [attribute.name]: event.target.value })}
                onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addValue(attribute.name); } }} />
              <Button variant="secondary" onClick={() => addValue(attribute.name)}><Plus size={16} /> Ajouter</Button>
            </div>
          </div>)}</div>}
          <div className="stock-matrix">
            <div className="stock-matrix-head">
              <div><strong>Matrice des variantes</strong><p className="stock-counter">Le prix spécifique est facultatif et remplace le prix de base.</p></div>
              <span className="stock-tag">Stock total : {distributed}</span>
            </div>
            <div className="stock-matrix-scroll">
              <table>
                <thead><tr><th>Variante</th><th>Image</th><th>SKU</th><th>Quantité</th><th>Prix spécifique</th></tr></thead>
                <tbody>{combos.map((combination, index) => {
                  const row = rowFor(combination);
                  const skuError = fieldErrors[`variants.${index}.reference`]?.[0];
                  return <tr key={combination.key}>
                    <td><div className="stock-combo">{combination.parts.length ? combination.parts.map((part) => <span key={part.attribute}>{part.attribute}: {part.value}</span>) : <span>Produit simple</span>}</div></td>
                    <td><label className="stock-row-image">{row.image ? <><img src={row.preview} alt="" />Changer</> : <><ImagePlus size={15} />Ajouter une image</>}
                      <input hidden type="file" accept="image/jpeg,image/jpg,image/png,image/webp" onChange={(event) => setRow(combination, { image: event.target.files?.[0] ?? null })} /></label></td>
                    <td><input aria-label={`SKU ${label(combination) || 'du produit'}`} maxLength={255} value={row.reference} onChange={(event) => setRow(combination, { reference: event.target.value })} />
                      {skuError && <small role="alert">{skuError}</small>}</td>
                    <td><input aria-label={`Quantité ${label(combination) || 'du produit'}`} type="number" min={0} step={1} value={row.quantity} onChange={(event) => setRow(combination, { quantity: event.target.value })} /></td>
                    <td><span className="stock-suffix"><input aria-label={`Prix spécifique ${label(combination) || 'du produit'}`} type="number" min={0} step="0.01" placeholder="Prix de base" value={row.price} onChange={(event) => setRow(combination, { price: event.target.value })} /><span>MAD</span></span></td>
                  </tr>;
                })}</tbody>
              </table>
            </div>
          </div>
          {mismatch && <p className="stock-banner" role="status"><CircleAlert size={18} />La quantité distribuée ({distributed}) doit être égale à la quantité totale renseignée ({totalQuantity}).</p>}
        </>}

        {error && <p className="stock-banner" role="alert"><CircleAlert size={18} />{error}</p>}

        <div className="stock-actions">
          <Button variant="secondary" disabled={step === 1 || busy} onClick={() => setStep(step - 1)}><ArrowLeft size={17} /> Étape précédente</Button>
          {step < lastStep
            ? <Button disabled={!canContinue || busy} onClick={() => setStep(step + 1)}>
              {step === 2 ? label$('next', 'Suivant') : 'Continuer'} <ArrowRight size={17} />
            </Button>
            : <Button disabled={busy || !canCreate} onClick={() => void submit()}>
              {busy ? <><LoaderCircle className="spin" size={17} /> {label$('creating', 'Création…')}</> : <><Save size={17} /> {label$('createProductAction', 'Créer le produit')}</>}
            </Button>}
        </div>
      </section>

      <aside className="card stock-summary">
        <h2>Résumé</h2>
        <dl>
          <dt>Type</dt><dd>{type?.label || 'À choisir'}</dd>
          <dt>Variantes</dt><dd>{!hasVariants ? label$('noVariant', 'Sans variante') : type ? combos.length : 0}</dd>
          <dt>Stock total</dt><dd>{hasVariants ? (type ? distributed : 0) : Number(quantity) || 0}</dd>
          <dt>Prix de base</dt><dd>{sellingPrice.trim() === '' ? 'À renseigner' : money(Number(sellingPrice))}</dd>
          <dt>Image principale</dt><dd>{image ? '1/1' : '0/1'}</dd>
        </dl>
        <div className="stock-note">
          <strong><Check size={17} /> Isolation du projet active</strong>
          <p>Le produit et toutes ses variantes seront rattachés au projet de votre session par le serveur.</p>
        </div>
      </aside>
    </div>

    <ConfirmDialog
      open={confirmDropVariants}
      danger
      title={label$('dropVariantsTitle', 'Abandonner la configuration des variantes ?')}
      text={<p>{label$('dropVariantsText', 'Les combinaisons, SKU et quantités saisis seront perdus et le produit sera créé sans variante.')}</p>}
      confirmLabel={label$('dropVariantsConfirm', 'Abandonner les variantes')}
      cancelLabel={label$('cancel', 'Annuler')}
      onConfirm={() => { setHasVariants(false); clearVariants(); setConfirmDropVariants(false); }}
      onCancel={() => setConfirmDropVariants(false)}
    />
  </div>;
}
