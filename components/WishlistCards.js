
'use client';
import { GiftPlaceholder } from './Decor';
import { hostOf } from './api';

export function Thumb({ link }) {
  return (
    <div className="thumb">
      <a href={link.url} target="_blank" rel="noopener noreferrer" title={link.url}>
        <img
          src={link.image || GiftPlaceholder}
          alt="Product"
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = GiftPlaceholder;
          }}
        />
      </a>
      <a href={link.url} target="_blank" rel="noopener noreferrer">
        {hostOf(link.url)}
      </a>
    </div>
  );
}

export function ItemCard({ item, index, onEdit, onDelete }) {
  return (
    <div className="item">
      <div className="muted" style={{ fontSize: '.8rem', fontWeight: 800 }}>
        WISH #{index + 1}
      </div>

      <h3>{item.name}</h3>

      {item.description && (
        <p
          className="muted"
          style={{
            marginTop: 4,
            marginBottom: 12,
            whiteSpace: 'pre-wrap',
            overflowWrap: 'anywhere',
            wordBreak: 'break-word',
            lineHeight: 1.6,
            maxWidth: '100%',
          }}
        >
          {item.description}
        </p>
      )}

      {item.links.length ? (
        <div className="thumbs">
          {item.links.map((l) => (
            <Thumb key={l.id} link={l} />
          ))}
        </div>
      ) : (
        <p className="muted">No product links added.</p>
      )}

      {(onEdit || onDelete) && (
        <div className="row">
          {onEdit && (
            <button className="btn small green" onClick={() => onEdit(item)}>
              Edit
            </button>
          )}
          {onDelete && (
            <button className="btn small danger" onClick={() => onDelete(item)}>
              Delete
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function ItemGrid({ items, empty = 'No wishlist items yet.' }) {
  return items.length ? (
    <div className="items">
      {items.map((it, i) => (
        <ItemCard key={it.id} item={it} index={i} />
      ))}
    </div>
  ) : (
    <p className="muted">{empty}</p>
  );
}
