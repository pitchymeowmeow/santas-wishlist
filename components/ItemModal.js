
'use client';

import { useEffect, useState } from 'react';
import Modal from './Modal';
import { api, isHttpUrl } from './api';

const blank = () => ({
  url: '',
  image: '',
  status: 'idle',
  fetchedFor: '',
  manual: false,
});

export default function ItemModal({ item, onClose, onSaved }) {
  const [name, setName] = useState(item?.name || '');
  const [description, setDescription] = useState(item?.description || '');

  const [links, setLinks] = useState(
    item?.links?.length
      ? item.links.map((l) => ({
          url: l.url,
          image: l.image || '',
          status: l.image ? 'found' : 'idle',
          fetchedFor: '',
          manual: false,
        }))
      : [blank()]
  );

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const patch = (i, p) =>
    setLinks((ls) =>
      ls.map((l, j) => (j === i ? { ...l, ...p } : l))
    );

  // Fetch or refresh image previews when a product URL changes.
  useEffect(() => {
    const timers = links.map((l, i) => {
      const url = l.url.trim();

      if (!isHttpUrl(url) || l.fetchedFor === url) return null;

      return setTimeout(async () => {
        setLinks((ls) =>
          ls.map((x, j) =>
            j === i && x.url.trim() === url
              ? { ...x, status: 'loading' }
              : x
          )
        );

        let image = '';

        try {
          const result = await api('/api/preview', {
            method: 'POST',
            body: { url },
          });

          image = result.image || '';
        } catch {
          image = '';
        }

        setLinks((ls) =>
          ls.map((x, j) =>
            j === i && x.url.trim() === url
              ? {
                  ...x,
                  image: x.manual ? x.image : image || x.image,
                  status: image || x.image ? 'found' : 'none',
                  fetchedFor: url,
                }
              : x
          )
        );
      }, 700);
    });

    return () => timers.forEach((t) => t && clearTimeout(t));

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [links.map((l) => l.url).join('\n')]);

  async function save() {
    setError('');

    if (!name.trim()) {
      return setError('Item name is required.');
    }

    if (description.length > 500) {
      return setError('Description must not exceed 500 characters.');
    }

    const filled = links.filter((l) => l.url.trim());

    const bad = filled.find((l) => !isHttpUrl(l.url));

    if (bad) {
      return setError(
        'Please enter valid links that start with http:// or https://'
      );
    }

    setBusy(true);

    try {
      const body = {
        name: name.trim(),
        description: description.trim(),
        links: filled.map((l) => ({
          url: l.url.trim(),
          image: l.image.trim() || undefined,
        })),
      };

      const r = item
        ? await api(`/api/wishlist/${item.id}`, {
            method: 'PUT',
            body,
          })
        : await api('/api/wishlist', {
            method: 'POST',
            body,
          });

      onSaved(r.items);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <Modal
      title={item ? 'Edit Wishlist Item' : 'Add Wishlist Item'}
      onClose={onClose}
    >
      <label htmlFor="iname">Item Name</label>

      <input
        id="iname"
        value={name}
        maxLength={100}
        onChange={(e) => setName(e.target.value)}
        placeholder="e.g. Wireless Headphones"
        autoFocus
      />

      <label htmlFor="idescription">
        Description <span className="muted">(optional)</span>
      </label>

      <textarea
        id="idescription"
        value={description}
        maxLength={500}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="e.g. Preferred color, size, model, or other details..."
        rows={3}
      />

      <small className="muted">
        {description.length}/500 characters
      </small>

      <label>
        Product Links <span className="muted">(optional, up to 3)</span>
      </label>

      {links.map((l, i) => (
        <div key={i} className="linkrow">
          <div className="prev">
            {l.image ? (
              <img
                src={l.image}
                alt="Preview"
                referrerPolicy="no-referrer"
                onError={() =>
                  patch(i, { image: '', status: 'none', manual: false })
                }
              />
            ) : l.status === 'loading' ? (
              '⏳'
            ) : (
              '🎁'
            )}
          </div>

          <div className="grow">
            <input
              value={l.url}
              placeholder={`Product URL ${i + 1}`}
              onChange={(e) =>
                patch(i, {
                  url: e.target.value,
                  status: 'idle',
                  fetchedFor: '',
                  manual: false,
                })
              }
              inputMode="url"
            />

            <input
              style={{ marginTop: 6 }}
              value={l.image}
              placeholder="Image URL (optional)"
              onChange={(e) =>
                patch(i, {
                  image: e.target.value,
                  manual: true,
                  status: e.target.value ? 'found' : 'none',
                })
              }
            />

            {l.status === 'loading' && (
              <small className="muted">Finding product image...</small>
            )}

            {l.status === 'none' && !l.image && (
              <small className="muted">
                No image found automatically. You can paste an image URL above.
              </small>
            )}
          </div>

          <button
            className="link"
            onClick={() =>
              setLinks((ls) =>
                ls.length > 1
                  ? ls.filter((_, j) => j !== i)
                  : [blank()]
              )
            }
            aria-label={`Remove link ${i + 1}`}
          >
            Remove
          </button>
        </div>
      ))}

      {links.length < 3 && (
        <button
          className="link"
          style={{ marginTop: 12 }}
          onClick={() => setLinks((ls) => [...ls, blank()])}
        >
          + Add Another Link
        </button>
      )}

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      <div className="modal-actions">
        <button className="btn ghost" onClick={onClose}>
          Cancel
        </button>

        <button className="btn" disabled={busy} onClick={save}>
          {busy ? 'Saving…' : 'Save Item'}
        </button>
      </div>
    </Modal>
  );
}
